"use server";

import { FieldValue } from "firebase-admin/firestore";
import { db } from "@/lib/firebase-admin";
import { writeLog } from "@/lib/audit";
import { ActionError, adminActor, currentActor, run } from "@/lib/action-helpers";
import { describeFormChanges } from "@/lib/form-diff";
import { applyOfficeVersion, OFFICE_VERSIONS, officeVersionId, toForm, toOfficeVersion } from "@/lib/data";
import { formSchema, idSchema } from "@/lib/validation";
import type { AppUser, FormField } from "@/lib/types";

async function officeNames(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const docs = await db().getAll(...ids.map((id) => db().collection("offices").doc(id)));
  return new Map(docs.filter((doc) => doc.exists).map((doc) => [doc.id, doc.get("name") as string]));
}

function cleanFields(fields: FormField[]): FormField[] {
  return fields.map((field) => ({
    id: field.id,
    label: field.label,
    type: field.type,
    required: field.required,
    ...(field.type === "select" ? { options: [...new Set(field.options ?? [])] } : {}),
    ...(field.role ? { role: field.role } : {}),
  }));
}

/** The office whose version is being changed: a receptionist's own office, or the one an admin chose. */
function targetOffice(actor: AppUser, requested: string | null | undefined): string | null {
  if (actor.role === "admin") return requested ? idSchema.parse(requested) : null;
  if (!actor.officeId) throw new ActionError("You are not assigned to an office yet. Ask an administrator.");
  return actor.officeId;
}

/**
 * Saves a form.
 *
 * Forms are shared templates that administrators create and assign to offices. Editing a form
 * *for an office* (what a receptionist always does, and what an administrator does by passing
 * `officeId`) saves that office's own version, leaving the template and every other office
 * untouched. Assignment and active/inactive always belong to the template.
 */
export async function saveForm(id: string | null, input: unknown, officeId?: string | null) {
  return run(async () => {
    const actor = await currentActor();
    const parsed = formSchema.parse(input);
    const fields = cleanFields(parsed.fields as FormField[]);
    const forms = db().collection("forms");
    const stamp = {
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: { uid: actor.uid, name: actor.name },
    };

    if (id === null) {
      if (actor.role !== "admin") throw new ActionError("Only an administrator can create forms.");
      const names = await officeNames(parsed.officeIds);
      const officeIds = parsed.officeIds.filter((item) => names.has(item));
      const ref = forms.doc();
      const batch = db().batch();
      batch.create(ref, {
        name: parsed.name,
        description: parsed.description,
        fields,
        officeIds,
        active: parsed.active,
        createdAt: FieldValue.serverTimestamp(),
        ...stamp,
      });
      writeLog(
        {
          actor,
          category: "form",
          action: "form.create",
          summary: `Created form “${parsed.name}”`,
          changes: [
            `${fields.length} field${fields.length === 1 ? "" : "s"}`,
            ...officeIds.map((item) => `Assigned to ${names.get(item)}`),
          ],
          targetId: ref.id,
        },
        batch,
      );
      await batch.commit();
      return ref.id;
    }

    const ref = forms.doc(idSchema.parse(id));
    const office = targetOffice(actor, officeId);

    if (office) {
      const versionRef = db().collection(OFFICE_VERSIONS).doc(officeVersionId(ref.id, office));
      await db().runTransaction(async (transaction) => {
        const [templateDoc, versionDoc] = await Promise.all([transaction.get(ref), transaction.get(versionRef)]);
        const template = templateDoc.exists ? toForm(templateDoc) : null;
        if (!template || !template.officeIds.includes(office)) {
          throw new ActionError("That form is not assigned to this office.");
        }
        const before = applyOfficeVersion(template, versionDoc.exists ? toOfficeVersion(versionDoc) : null);
        const after = { ...before, name: parsed.name, description: parsed.description, fields };
        const changes = describeFormChanges(before, after, () => "");
        if (!changes.length) return;
        const name = (await officeNames([office])).get(office) ?? "the office";
        transaction.set(versionRef, {
          formId: ref.id,
          officeId: office,
          name: after.name,
          description: after.description,
          fields,
          ...stamp,
        });
        writeLog(
          {
            actor,
            category: "form",
            action: before.customised ? "form.office_update" : "form.office_customise",
            summary: before.customised
              ? `Edited ${name}’s version of form “${after.name}”`
              : `Customised form “${template.name}” for ${name}`,
            changes,
            targetId: ref.id,
            officeId: office,
            officeName: name,
          },
          transaction,
        );
      });
      return ref.id;
    }

    // Template edit (administrators only reach this branch).
    const existingVersions = await db().collection(OFFICE_VERSIONS).where("formId", "==", ref.id).get();
    await db().runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new ActionError("That form no longer exists.");
      const before = toForm(snapshot);
      const names = await officeNames([...new Set([...before.officeIds, ...parsed.officeIds])]);
      const after = {
        name: parsed.name,
        description: parsed.description,
        fields,
        officeIds: parsed.officeIds.filter((item) => names.has(item)),
        active: parsed.active,
      };
      const changes = describeFormChanges(before, after, (item) => names.get(item) ?? "a deleted office");
      if (!changes.length) return;
      // An office that loses the form loses its own version of it too.
      for (const version of existingVersions.docs) {
        const versionOffice = version.get("officeId") as string;
        if (after.officeIds.includes(versionOffice)) continue;
        transaction.delete(version.ref);
        changes.push(`Removed ${names.get(versionOffice) ?? "an office"}’s own version`);
      }
      transaction.update(ref, { ...after, ...stamp });
      writeLog(
        {
          actor,
          category: "form",
          action: "form.update",
          summary: `Edited form “${after.name}”`,
          changes,
          targetId: ref.id,
        },
        transaction,
      );
    });
    return ref.id;
  });
}

/** Discards an office's own version of a form so the office uses the shared template again. */
export async function resetOfficeForm(id: string, officeId?: string | null) {
  return run(async () => {
    const actor = await currentActor();
    const office = targetOffice(actor, officeId);
    if (!office) throw new ActionError("Choose the office to reset.");
    const formId = idSchema.parse(id);
    const versionRef = db().collection(OFFICE_VERSIONS).doc(officeVersionId(formId, office));
    const [version, template, names] = await Promise.all([
      versionRef.get(),
      db().collection("forms").doc(formId).get(),
      officeNames([office]),
    ]);
    if (!version.exists) return;
    const name = names.get(office) ?? "the office";
    const batch = db().batch();
    batch.delete(versionRef);
    writeLog(
      {
        actor,
        category: "form",
        action: "form.office_reset",
        summary: `Reset ${name} to the standard form “${template.get("name") ?? version.get("name")}”`,
        targetId: formId,
        officeId: office,
        officeName: name,
      },
      batch,
    );
    await batch.commit();
  });
}

export async function deleteForm(id: string) {
  return run(async () => {
    const actor = await adminActor();
    const ref = db().collection("forms").doc(idSchema.parse(id));
    const [form, versions] = await Promise.all([
      ref.get(),
      db().collection(OFFICE_VERSIONS).where("formId", "==", ref.id).get(),
    ]);
    if (!form.exists) throw new ActionError("That form no longer exists.");
    const batch = db().batch();
    batch.delete(ref);
    for (const version of versions.docs) batch.delete(version.ref);
    writeLog(
      {
        actor,
        category: "form",
        action: "form.delete",
        summary: `Deleted form “${form.get("name")}”`,
        changes: versions.size ? [`Removed ${versions.size} office version${versions.size === 1 ? "" : "s"}`] : [],
        targetId: ref.id,
      },
      batch,
    );
    await batch.commit();
  });
}

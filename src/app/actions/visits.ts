"use server";

import { FieldValue } from "firebase-admin/firestore";
import { db } from "@/lib/firebase-admin";
import { writeLog } from "@/lib/audit";
import { ActionError, currentActor, run } from "@/lib/action-helpers";
import { applyOfficeVersion, OFFICE_VERSIONS, officeVersionId, toForm, toOfficeVersion } from "@/lib/data";
import { cleanAnswer, idSchema } from "@/lib/validation";
import { effectiveRole, visitFacts } from "@/lib/visit-roles";

export async function checkIn(input: { officeId?: string; formId: string; values: Record<string, string> }) {
  return run(async () => {
    const actor = await currentActor();
    // Receptionists always check in at their own office; administrators choose one.
    const officeId = actor.role === "receptionist" ? actor.officeId : input.officeId;
    if (!officeId) throw new ActionError("You are not assigned to an office yet. Ask an administrator.");
    const formId = idSchema.parse(input.formId);
    const [office, formDoc, versionDoc] = await Promise.all([
      db().collection("offices").doc(idSchema.parse(officeId)).get(),
      db().collection("forms").doc(formId).get(),
      db().collection(OFFICE_VERSIONS).doc(officeVersionId(formId, officeId)).get(),
    ]);
    if (!office.exists) throw new ActionError("That office no longer exists.");
    const template = formDoc.exists ? toForm(formDoc) : null;
    if (!template || !template.active || !template.officeIds.includes(office.id)) {
      throw new ActionError("That form is not available at this office. Reload and try again.");
    }
    // Use the office's own version of the form when it has one.
    const form = applyOfficeVersion(template, versionDoc.exists ? toOfficeVersion(versionDoc) : null);
    let answers;
    try {
      answers = form.fields.map((field) => ({
        label: field.label,
        value: cleanAnswer(field, input.values?.[field.id]),
      }));
    } catch (error) {
      throw new ActionError((error as Error).message);
    }
    const facts = visitFacts(form.fields.map(effectiveRole), answers);
    const { visitorName } = facts;
    const officeName = office.get("name") as string;
    const ref = db().collection("visits").doc();
    const batch = db().batch();
    batch.create(ref, {
      officeId: office.id,
      officeName,
      formId: form.id,
      formName: form.name,
      ...facts,
      answers,
      status: "in",
      arrivedAt: FieldValue.serverTimestamp(),
      departedAt: null,
      checkedInBy: { uid: actor.uid, name: actor.name },
      checkedOutBy: null,
    });
    writeLog(
      {
        actor,
        category: "visit",
        action: "visit.check_in",
        summary: `Checked in ${visitorName}`,
        changes: [`Form: ${form.name}`],
        targetId: ref.id,
        officeId: office.id,
        officeName,
      },
      batch,
    );
    await batch.commit();
  });
}

export async function checkOut(visitId: string) {
  return run(async () => {
    const actor = await currentActor();
    const ref = db().collection("visits").doc(idSchema.parse(visitId));
    await db().runTransaction(async (transaction) => {
      const visit = (await transaction.get(ref)).data();
      if (!visit || (actor.role !== "admin" && visit.officeId !== actor.officeId)) {
        throw new ActionError("That visit is not at your office.");
      }
      if (visit.status !== "in") return;
      transaction.update(ref, {
        status: "out",
        departedAt: FieldValue.serverTimestamp(),
        checkedOutBy: { uid: actor.uid, name: actor.name },
      });
      writeLog(
        {
          actor,
          category: "visit",
          action: "visit.check_out",
          summary: `Checked out ${visit.visitorName}`,
          targetId: ref.id,
          officeId: visit.officeId,
          officeName: visit.officeName,
        },
        transaction,
      );
    });
  });
}

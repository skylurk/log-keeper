"use server";

import { FieldValue } from "firebase-admin/firestore";
import { db } from "@/lib/firebase-admin";
import { writeLog } from "@/lib/audit";
import { OFFICE_VERSIONS } from "@/lib/data";
import { ActionError, adminActor, run } from "@/lib/action-helpers";
import { idSchema, officeSchema } from "@/lib/validation";

export async function saveOffice(id: string | null, input: unknown) {
  return run(async () => {
    const actor = await adminActor();
    const office = officeSchema.parse(input);
    const offices = db().collection("offices");
    const batch = db().batch();
    if (id === null) {
      const ref = offices.doc();
      batch.create(ref, { ...office, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      writeLog(
        {
          actor,
          category: "office",
          action: "office.create",
          summary: `Created office “${office.name}”`,
          targetId: ref.id,
          officeId: ref.id,
          officeName: office.name,
        },
        batch,
      );
    } else {
      const ref = offices.doc(idSchema.parse(id));
      const before = (await ref.get()).data();
      if (!before) throw new ActionError("That office no longer exists.");
      const changes: string[] = [];
      if (before.name !== office.name) changes.push(`Renamed “${before.name}” to “${office.name}”`);
      if ((before.location ?? "") !== office.location) {
        changes.push(office.location ? `Location set to “${office.location}”` : "Location cleared");
      }
      if (!changes.length) return;
      batch.update(ref, { ...office, updatedAt: FieldValue.serverTimestamp() });
      writeLog(
        {
          actor,
          category: "office",
          action: "office.update",
          summary: `Updated office “${office.name}”`,
          changes,
          targetId: ref.id,
          officeId: ref.id,
          officeName: office.name,
        },
        batch,
      );
    }
    await batch.commit();
  });
}

export async function deleteOffice(id: string) {
  return run(async () => {
    const actor = await adminActor();
    const ref = db().collection("offices").doc(idSchema.parse(id));
    const office = (await ref.get()).data();
    if (!office) throw new ActionError("That office no longer exists.");
    const staff = await db().collection("users").where("officeId", "==", ref.id).limit(1).get();
    if (!staff.empty) {
      throw new ActionError("Move or remove this office’s receptionists before deleting it.");
    }
    const forms = await db().collection("forms").where("officeIds", "array-contains", ref.id).get();
    const versions = await db().collection(OFFICE_VERSIONS).where("officeId", "==", ref.id).get();
    const batch = db().batch();
    for (const form of forms.docs) batch.update(form.ref, { officeIds: FieldValue.arrayRemove(ref.id) });
    for (const version of versions.docs) batch.delete(version.ref);
    batch.delete(ref);
    writeLog(
      {
        actor,
        category: "office",
        action: "office.delete",
        summary: `Deleted office “${office.name}”`,
        changes: forms.size ? [`Unassigned ${forms.size} form${forms.size === 1 ? "" : "s"}`] : [],
        targetId: ref.id,
        officeName: office.name,
      },
      batch,
    );
    await batch.commit();
  });
}

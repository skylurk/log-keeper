"use server";

import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, db } from "@/lib/firebase-admin";
import { writeLog } from "@/lib/audit";
import { ActionError, adminActor, run } from "@/lib/action-helpers";
import { idSchema, passwordSchema, personCreateSchema, personUpdateSchema } from "@/lib/validation";
import type { AppUser, Role } from "@/lib/types";

const LABEL: Record<Role, string> = { admin: "administrator", receptionist: "receptionist" };

async function officeName(id: string | undefined): Promise<string> {
  const name = id ? (await db().collection("offices").doc(id).get()).get("name") : null;
  if (!name) throw new ActionError("Choose an existing office.");
  return name;
}

/** Loads the account being managed. Administrators manage others here and themselves in Profile. */
async function target(uid: string, actor: AppUser, action?: string) {
  const ref = db().collection("users").doc(idSchema.parse(uid));
  const data = (await ref.get()).data();
  if (!data || (data.role !== "admin" && data.role !== "receptionist")) {
    throw new ActionError("That account no longer exists.");
  }
  if (action && ref.id === actor.uid) throw new ActionError(`You cannot ${action} your own account.`);
  return { ref, data, role: data.role as Role };
}

export async function createPerson(input: unknown) {
  return run(async () => {
    const actor = await adminActor();
    const { role, name, email, password, officeId } = personCreateSchema.parse(input);
    const office = role === "receptionist" ? await officeName(officeId) : null;
    const account = await adminAuth().createUser({ email, password, displayName: name });
    try {
      // The role claim is what grants access; the profile mirrors it for listing.
      await adminAuth().setCustomUserClaims(account.uid, { role });
      const batch = db().batch();
      batch.set(db().collection("users").doc(account.uid), {
        name,
        email,
        role,
        officeId: role === "receptionist" ? officeId : null,
        disabled: false,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: actor.uid,
      });
      writeLog(
        {
          actor,
          category: role,
          action: `${role}.create`,
          summary: `Created ${LABEL[role]} ${name} (${email})`,
          changes: office ? [`Assigned to ${office}`] : [],
          targetId: account.uid,
          officeId: role === "receptionist" ? officeId : null,
          officeName: office,
        },
        batch,
      );
      await batch.commit();
    } catch (error) {
      // Do not leave a sign-in without a profile behind.
      await adminAuth().deleteUser(account.uid).catch(() => {});
      throw error;
    }
  });
}

export async function updatePerson(uid: string, input: unknown) {
  return run(async () => {
    const actor = await adminActor();
    const { ref, data, role } = await target(uid, actor);
    const { name, officeId } = personUpdateSchema.parse(input);
    const changes: string[] = [];
    let office: string | null = null;
    if (data.name !== name) changes.push(`Renamed “${data.name}” to “${name}”`);
    if (role === "receptionist") {
      office = await officeName(officeId);
      if (data.officeId !== officeId) changes.push(`Moved to ${office}`);
    }
    if (!changes.length) return;
    if (data.name !== name) await adminAuth().updateUser(ref.id, { displayName: name });
    const batch = db().batch();
    batch.update(ref, {
      name,
      ...(role === "receptionist" ? { officeId } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    writeLog(
      {
        actor,
        category: role,
        action: `${role}.update`,
        summary: `Updated ${LABEL[role]} ${name}`,
        changes,
        targetId: ref.id,
        officeId: role === "receptionist" ? officeId : null,
        officeName: office,
      },
      batch,
    );
    await batch.commit();
  });
}

export async function setPersonDisabled(uid: string, disabled: boolean) {
  return run(async () => {
    const actor = await adminActor();
    const { ref, data, role } = await target(uid, actor, "disable");
    await adminAuth().updateUser(ref.id, { disabled });
    if (disabled) await adminAuth().revokeRefreshTokens(ref.id);
    const batch = db().batch();
    batch.update(ref, { disabled, updatedAt: FieldValue.serverTimestamp() });
    writeLog(
      {
        actor,
        category: role,
        action: disabled ? `${role}.disable` : `${role}.enable`,
        summary: `${disabled ? "Disabled" : "Re-enabled"} ${LABEL[role]} ${data.name}`,
        targetId: ref.id,
        officeId: data.officeId ?? null,
      },
      batch,
    );
    await batch.commit();
  });
}

export async function resetPersonPassword(uid: string, password: unknown) {
  return run(async () => {
    const actor = await adminActor();
    const { ref, data, role } = await target(uid, actor, "reset the password of");
    await adminAuth().updateUser(ref.id, { password: passwordSchema.parse(password) });
    await adminAuth().revokeRefreshTokens(ref.id);
    await writeLog({
      actor,
      category: role,
      action: `${role}.password_reset`,
      summary: `Reset the password for ${LABEL[role]} ${data.name}`,
      targetId: ref.id,
      officeId: data.officeId ?? null,
    });
  });
}

export async function deletePerson(uid: string) {
  return run(async () => {
    const actor = await adminActor();
    const { ref, data, role } = await target(uid, actor, "delete");
    await adminAuth()
      .deleteUser(ref.id)
      .catch((error: { code?: string }) => {
        if (error.code !== "auth/user-not-found") throw error;
      });
    const batch = db().batch();
    batch.delete(ref);
    writeLog(
      {
        actor,
        category: role,
        action: `${role}.delete`,
        summary: `Deleted ${LABEL[role]} ${data.name} (${data.email})`,
        targetId: ref.id,
        officeId: data.officeId ?? null,
      },
      batch,
    );
    await batch.commit();
  });
}

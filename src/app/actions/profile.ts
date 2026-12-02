"use server";

import { cookies } from "next/headers";
import { adminAuth, db } from "@/lib/firebase-admin";
import { writeLog } from "@/lib/audit";
import { ActionError, currentActor, run } from "@/lib/action-helpers";
import { verifyPassword } from "@/lib/password";
import { SESSION_COOKIE, SESSION_MS } from "@/lib/session";
import { nameSchema, passwordSchema } from "@/lib/validation";

export async function updateProfile(input: { name: string }) {
  return run(async () => {
    const actor = await currentActor();
    const name = nameSchema.parse(input.name);
    if (name === actor.name) return;
    await adminAuth().updateUser(actor.uid, { displayName: name });
    const batch = db().batch();
    batch.set(db().collection("users").doc(actor.uid), { name }, { merge: true });
    writeLog(
      {
        actor,
        category: "profile",
        action: "profile.update",
        summary: `${actor.name} changed their display name to “${name}”`,
        officeId: actor.officeId,
      },
      batch,
    );
    await batch.commit();
  });
}

export async function changePassword(input: { current: string; next: string }) {
  return run(async () => {
    const actor = await currentActor();
    const next = passwordSchema.parse(input.next);
    if (!(await verifyPassword(actor.email, String(input.current ?? "")))) {
      throw new ActionError("Your current password is incorrect.");
    }
    // Changing the password signs every device out, so start a fresh session for this one.
    await adminAuth().updateUser(actor.uid, { password: next });
    const fresh = await verifyPassword(actor.email, next);
    if (fresh) {
      const session = await adminAuth().createSessionCookie(fresh.idToken, { expiresIn: SESSION_MS });
      (await cookies()).set(SESSION_COOKIE, session, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: SESSION_MS / 1000,
      });
    }
    await writeLog({
      actor,
      category: "profile",
      action: "profile.password_change",
      summary: `${actor.name} changed their password`,
      officeId: actor.officeId,
    });
  });
}

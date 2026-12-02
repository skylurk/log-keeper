"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, bootstrapAdminUids, db } from "@/lib/firebase-admin";
import { writeLog } from "@/lib/audit";
import { verifyPassword } from "@/lib/password";
import { getCurrentUser, loadAppUser, SESSION_COOKIE, SESSION_MS } from "@/lib/session";

export type SignInState = { error?: string; email?: string };

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const attempts = new Map<string, { count: number; until: number }>();

/** Per-instance throttle on failed sign-ins; Firebase applies its own account-level limits too. */
function throttled(key: string): boolean {
  const now = Date.now();
  for (const [name, record] of attempts) if (record.until <= now) attempts.delete(name);
  return (attempts.get(key)?.count ?? 0) >= MAX_ATTEMPTS;
}
function recordFailure(key: string) {
  const record = attempts.get(key) ?? { count: 0, until: Date.now() + WINDOW_MS };
  record.count++;
  attempts.set(key, record);
}

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };

  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${forwarded}|${email}`;
  if (throttled(key)) return { error: "Too many attempts. Try again in ten minutes.", email };

  let user;
  try {
    const verified = await verifyPassword(email, password);
    if (!verified) {
      recordFailure(key);
      return { error: "Incorrect email or password.", email };
    }
    let { idToken } = verified;
    const account = await adminAuth().getUser(verified.uid);
    let role: unknown = account.customClaims?.role;
    if (role !== "admin" && bootstrapAdminUids().has(verified.uid)) {
      // First sign-in of a bootstrap administrator: grant the claim, then sign in again so the
      // session is issued from a token that carries it.
      await adminAuth().setCustomUserClaims(verified.uid, { ...account.customClaims, role: "admin" });
      idToken = (await verifyPassword(email, password))?.idToken ?? idToken;
      role = "admin";
    }
    user = await loadAppUser(verified.uid, role);
    if (!user) {
      recordFailure(key);
      return { error: "This account does not have access to Log Keeper.", email };
    }
    if (user.role === "admin") {
      await db().collection("users").doc(user.uid).set(
        { email: user.email, name: user.name, role: "admin" },
        { merge: true },
      );
    }
    const session = await adminAuth().createSessionCookie(idToken, { expiresIn: SESSION_MS });
    (await cookies()).set(SESSION_COOKIE, session, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MS / 1000,
    });
    await db().collection("users").doc(user.uid).set({ lastSignInAt: FieldValue.serverTimestamp() }, { merge: true });
    await writeLog({
      actor: user,
      category: "auth",
      action: "auth.sign_in",
      summary: `${user.name} signed in`,
      officeId: user.officeId,
    });
  } catch (error) {
    console.error(error);
    return { error: "Sign-in is unavailable right now. Try again shortly.", email };
  }
  attempts.delete(key);
  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  const user = await getCurrentUser();
  (await cookies()).delete(SESSION_COOKIE);
  if (user) {
    await writeLog({
      actor: user,
      category: "auth",
      action: "auth.sign_out",
      summary: `${user.name} signed out`,
      officeId: user.officeId,
    });
  }
}

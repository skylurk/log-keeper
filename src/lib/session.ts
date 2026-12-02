import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, db } from "./firebase-admin";
import type { AppUser } from "./types";

export const SESSION_COOKIE = "lk_session";
export const SESSION_MS = 12 * 60 * 60 * 1000;

const SIGNED_OUT_CODES = new Set([
  "auth/argument-error",
  "auth/invalid-session-cookie",
  "auth/session-cookie-expired",
  "auth/session-cookie-revoked",
  "auth/user-disabled",
  "auth/user-not-found",
]);

/**
 * Builds the app user from the `role` custom claim on the Firebase account (the source of truth
 * for what someone may do) and their profile in the `users` collection (name, office, disabled).
 */
export async function loadAppUser(uid: string, claimedRole: unknown): Promise<AppUser | null> {
  if (claimedRole !== "admin" && claimedRole !== "receptionist") return null;
  const profile = (await db().collection("users").doc(uid).get()).data();
  if (profile?.disabled) return null;
  if (profile) {
    return {
      uid,
      email: profile.email ?? "",
      name: profile.name || profile.email || "User",
      role: claimedRole,
      officeId: claimedRole === "receptionist" ? (profile.officeId ?? null) : null,
    };
  }
  // An administrator promoted outside the app has no profile until their first sign-in.
  if (claimedRole !== "admin") return null;
  const account = await adminAuth().getUser(uid);
  return {
    uid,
    email: account.email ?? "",
    name: account.displayName || account.email || "Administrator",
    role: "admin",
    officeId: null,
  };
}

/** The signed-in user for this request, or null. Verified against Firebase on every request. */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  let claims: { uid: string; role?: unknown };
  await io(); // verifying checks the token against the current time, which is request-time data
  try {
    claims = await adminAuth().verifySessionCookie(token, true);
  } catch (error) {
    if (SIGNED_OUT_CODES.has((error as { code?: string }).code ?? "")) return null;
    throw error;
  }
  return loadAppUser(claims.uid, claims.role);
});

export async function requireUser(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<AppUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}

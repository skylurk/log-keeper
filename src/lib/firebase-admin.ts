import "server-only";
import { applicationDefault, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID is not set.");
  return initializeApp({ projectId, credential: applicationDefault() });
}

export const adminAuth = () => getAuth(app());
export const db = () => getFirestore(app());

/**
 * UIDs promoted to administrator the first time they sign in, so there is a way in before any
 * administrator exists. After that the `role` custom claim on the account is what counts.
 */
export function bootstrapAdminUids(): Set<string> {
  return new Set(
    (process.env.FIREBASE_ADMIN_UIDS ?? "")
      .split(",")
      .map((uid) => uid.trim())
      .filter(Boolean),
  );
}

import "server-only";
import { applicationDefault, cert, getApps, initializeApp, type App, type Credential } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID is not set.");
  return initializeApp({ projectId, credential: credential() });
}

/**
 * Hosts with no key file and no built-in Google credentials (Vercel, for one) pass the
 * service-account key in FIREBASE_SERVICE_ACCOUNT, as the JSON itself or base64 of it.
 */
function credential(): Credential {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return applicationDefault();
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    return cert(JSON.parse(json));
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is not valid service-account JSON (or base64 of it).");
  }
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

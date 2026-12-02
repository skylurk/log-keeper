// Shared setup for the maintenance scripts. Run them with: node --env-file=.env scripts/<name>.mjs
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) {
  console.error("FIREBASE_PROJECT_ID is not set. Run with: node --env-file=.env scripts/<name>.mjs");
  process.exit(1);
}
const app = initializeApp({ projectId, credential: applicationDefault() });
export const auth = getAuth(app);
export const db = getFirestore(app);

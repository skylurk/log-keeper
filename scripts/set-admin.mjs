// Makes accounts administrators by setting the `role: "admin"` custom claim on them.
//
//   node --env-file=.env scripts/set-admin.mjs                  every UID in FIREBASE_ADMIN_UIDS
//   node --env-file=.env scripts/set-admin.mjs someone@work.com  one account, by email or UID
//
// The person must sign out and in again for the change to reach their session.
import { auth, db } from "./firebase.mjs";

const targets = process.argv.slice(2);
if (!targets.length) {
  targets.push(...(process.env.FIREBASE_ADMIN_UIDS ?? "").split(",").map((uid) => uid.trim()).filter(Boolean));
}
if (!targets.length) {
  console.error("Give an email or UID, or set FIREBASE_ADMIN_UIDS.");
  process.exit(1);
}

for (const target of targets) {
  const account = target.includes("@") ? await auth.getUserByEmail(target) : await auth.getUser(target);
  await auth.setCustomUserClaims(account.uid, { ...account.customClaims, role: "admin" });
  await db.collection("users").doc(account.uid).set(
    {
      email: account.email ?? "",
      name: account.displayName || account.email || "Administrator",
      role: "admin",
      officeId: null,
      disabled: false,
    },
    { merge: true },
  );
  console.log(`Administrator: ${account.email ?? account.uid}`);
}

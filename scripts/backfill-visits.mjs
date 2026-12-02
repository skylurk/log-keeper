// Adds the name key, reason, company and host to visits recorded before the app stored them,
// so visitor history and reports can find them. Safe to run more than once.
//
//   node --env-file=.env scripts/backfill-visits.mjs
import { db } from "./firebase.mjs";
import { visitFacts, visitorKey } from "./visit-facts.mjs";

const snapshot = await db.collection("visits").get();
const pending = snapshot.docs.filter((doc) => typeof doc.get("visitorKey") !== "string");
for (let index = 0; index < pending.length; index += 400) {
  const batch = db.batch();
  for (const doc of pending.slice(index, index + 400)) {
    const facts = visitFacts(doc.get("answers") ?? []);
    // Keep the name the visit was recorded under, and key the visitor by that name.
    const visitorName = doc.get("visitorName") ?? facts.visitorName;
    batch.update(doc.ref, { ...facts, visitorName, visitorKey: visitorKey(visitorName) });
  }
  await batch.commit();
}
console.log(`Updated ${pending.length} of ${snapshot.size} visits.`);

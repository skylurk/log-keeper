// Demo data to explore the app with. Everything it creates is tagged `seed: true`.
//
//   node --env-file=.env scripts/seed.mjs           create the demo data
//   node --env-file=.env scripts/seed.mjs --visits  replace only the demo visits with a fresh set
//   node --env-file=.env scripts/seed.mjs --clean   remove it again (and the demo sign-ins)
//
// Demo receptionists sign in with the password printed at the end of the run.
import { randomBytes } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { auth, db } from "./firebase.mjs";
import { visitFacts } from "./visit-facts.mjs";

const COLLECTIONS = ["offices", "forms", "formOverrides", "users", "visits", "logs"];
const HOUR = 60 * 60 * 1000;

const officeName = (id) => OFFICES.find((office) => office.id === id).name;

async function removeAll(query, label) {
  const snapshot = await query.get();
  for (let index = 0; index < snapshot.size; index += 400) {
    const batch = db.batch();
    for (const doc of snapshot.docs.slice(index, index + 400)) batch.delete(doc.ref);
    await batch.commit();
  }
  if (snapshot.size) console.log(`${label}: removed ${snapshot.size}`);
}

async function clean() {
  const [offices, users] = await Promise.all([
    db.collection("offices").where("seed", "==", true).get(),
    db.collection("users").where("seed", "==", true).get(),
  ]);
  // Anything recorded at a demo office or by a demo receptionist while exploring goes too.
  for (const office of offices.docs) {
    for (const name of ["visits", "logs", "formOverrides"]) {
      await removeAll(db.collection(name).where("officeId", "==", office.id), `${name} at ${office.get("name")}`);
    }
  }
  for (const user of users.docs) {
    await removeAll(db.collection("logs").where("actor.uid", "==", user.id), `logs by ${user.get("name")}`);
    await auth.deleteUser(user.id).catch((error) => {
      if (error.code !== "auth/user-not-found") throw error;
    });
  }
  for (const name of COLLECTIONS) {
    await removeAll(db.collection(name).where("seed", "==", true), name);
  }
  // Demo sign-ins left behind by an interrupted run have no profile, so look them up by email.
  for (const person of RECEPTIONISTS) {
    const account = await auth.getUserByEmail(person.email).catch(() => null);
    if (account) await auth.deleteUser(account.uid);
  }
  console.log("Done. Demo data removed.");
}

const field = (id, label, type = "text", required = false, options) => ({
  id,
  label,
  type,
  required,
  ...(options ? { options } : {}),
});

const OFFICES = [
  { id: "seed-head-office", name: "Head Office", location: "14 Riverside Drive" },
  { id: "seed-westlands", name: "Westlands Branch", location: "3rd Floor, Delta Towers" },
  { id: "seed-airport-depot", name: "Airport Depot", location: "Cargo Village, Gate 4" },
];

const FORMS = [
  {
    id: "seed-visitor",
    name: "Visitor check-in",
    description: "For guests coming to meet a member of staff.",
    active: true,
    officeIds: OFFICES.map((office) => office.id),
    fields: [
      field("name", "Full name", "text", true),
      field("company", "Company"),
      field("phone", "Phone number", "tel"),
      field("host", "Who are you visiting?", "text", true),
      field("purpose", "Purpose of visit", "select", true, ["Meeting", "Interview", "Maintenance", "Other"]),
    ],
  },
  {
    id: "seed-delivery",
    name: "Delivery",
    description: "For couriers dropping off or collecting packages.",
    active: true,
    officeIds: ["seed-head-office", "seed-airport-depot"],
    fields: [
      field("name", "Driver name", "text", true),
      field("company", "Courier company", "text", true),
      field("packages", "Number of packages", "number", true),
      field("recipient", "Recipient"),
    ],
  },
  {
    id: "seed-contractor",
    name: "Contractor sign-in",
    description: "For contractors working on site.",
    active: true,
    officeIds: ["seed-airport-depot"],
    fields: [
      field("name", "Full name", "text", true),
      field("company", "Company", "text", true),
      field("area", "Work area", "text", true),
      field("finish", "Expected finish date", "date"),
      field("notes", "Notes", "textarea"),
    ],
  },
  {
    id: "seed-event",
    name: "Event guest",
    description: "Used during open days. Currently switched off.",
    active: false,
    officeIds: ["seed-head-office"],
    fields: [field("name", "Full name", "text", true), field("email", "Email address", "email")],
  },
];

// Westlands has its own version of the visitor form, with a vehicle question added.
const WESTLANDS_VISITOR = {
  formId: "seed-visitor",
  officeId: "seed-westlands",
  name: "Visitor check-in",
  description: "For guests coming to meet a member of staff. Parking is limited, so we record vehicles.",
  fields: [...FORMS[0].fields, field("vehicle", "Vehicle registration")],
};

const RECEPTIONISTS = [
  { name: "Amina Otieno", email: "amina.demo@example.com", officeId: "seed-head-office" },
  { name: "Brian Mwangi", email: "brian.demo@example.com", officeId: "seed-westlands" },
  { name: "Carol Njeri", email: "carol.demo@example.com", officeId: "seed-airport-depot" },
];

const VISITORS = ["Grace Wanjiru", "Daniel Kiptoo", "Fatuma Ali", "Peter Kamau", "Lucy Achieng", "Samuel Mutua",
  "Joyce Chebet", "Hassan Omar", "Mercy Atieno", "Kevin Odhiambo", "Esther Nyambura", "Victor Kiprono",
  "Naomi Wambui", "Ibrahim Yusuf", "Caroline Muthoni", "George Otieno", "Purity Jepkoech", "Dennis Mwenda",
  "Agnes Adhiambo", "Moses Kariuki", "Zainab Abdi", "Stephen Njoroge", "Winnie Akinyi", "Patrick Barasa",
  "Rose Nduta", "Collins Kibet", "Halima Said", "Martin Gitau", "Beatrice Moraa", "Felix Onyango",
  "Sarah Wairimu", "Abdi Noor", "Irene Cherono", "James Macharia", "Lilian Auma", "Paul Lemayian"];
const COMPANIES = ["Acacia Logistics", "Baraka Supplies", "Savanna Tech", "Umoja Cleaning", "Kilele Consulting",
  "Jua Solar", "Tembo Freight", "Maji Safi Ltd", "Nyota Media", "Pwani Couriers"];
const HOSTS = ["Finance team", "Mary in HR", "Operations manager", "IT support", "The director", "Procurement",
  "Customer service", "Facilities"];
const AREAS = ["Loading bay", "Server room", "Roof", "Car park", "Cold store"];

// A small seeded generator so every run produces the same believable data.
let state = 20261203;
const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = (list) => list[Math.floor(random() * list.length)];
/** Picks with the weights given, e.g. weighted(["a","b"], [3, 1]) returns "a" three times in four. */
function weighted(list, weights) {
  let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
  return list[weights.findIndex((weight) => (roll -= weight) < 0)];
}
// A few regulars account for many of the visits; most people come once or twice.
const visitor = () => VISITORS[Math.floor(random() ** 2.2 * VISITORS.length)];
// Arrivals peak mid-morning and again after lunch.
const HOUR_WEIGHTS = { 8: 5, 9: 10, 10: 12, 11: 9, 12: 4, 13: 5, 14: 9, 15: 7, 16: 4, 17: 1 };
const arrivalHour = () => Number(weighted(Object.keys(HOUR_WEIGHTS), Object.values(HOUR_WEIGHTS))) + random();
// Typical stays by form, in minutes: [shortest, longest].
const STAY = { "seed-visitor": [20, 150], "seed-delivery": [5, 25], "seed-contractor": [90, 420] };
// Each person keeps the same employer from visit to visit.
const employer = (name) => COMPANIES[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COMPANIES.length];

function answersFor(form, name) {
  const values = {
    name,
    company: employer(name),
    phone: `07${String(Math.floor(random() * 90000000) + 10000000)}`,
    host: pick(HOSTS),
    purpose: weighted(["Meeting", "Interview", "Maintenance", "Other"], [10, 3, 4, 2]),
    packages: String(Math.floor(random() * 6) + 1),
    recipient: pick(HOSTS),
    area: pick(AREAS),
    finish: new Date(Date.now() + Math.ceil(random() * 6) * 24 * HOUR).toISOString().slice(0, 10),
    notes: random() < 0.3 ? "Needs access to the store room." : "",
    email: `${name.split(" ")[0].toLowerCase()}@example.com`,
    vehicle: random() < 0.5 ? `K${pick(["CA", "DB", "DG", "CX"])} ${Math.floor(random() * 900) + 100}${pick(["A", "K", "T", "X"])}` : "",
  };
  return form.fields.map((item) => ({ label: item.label, value: values[item.id] ?? "" }));
}

const VISIT_DAYS = 75;
// How busy each office is, and how its visits split across its forms.
const TRAFFIC = {
  "seed-head-office": { perDay: 6, forms: { "seed-visitor": 7, "seed-delivery": 3 } },
  "seed-westlands": { perDay: 3.5, forms: { "seed-visitor": 1 } },
  "seed-airport-depot": { perDay: 4.5, forms: { "seed-visitor": 2, "seed-delivery": 5, "seed-contractor": 3 } },
};

/**
 * Queues about ten weeks of visits during office hours (quiet Saturdays, closed Sundays) and
 * their log entries. A couple of visitors per office arrived within the last hour and are
 * still on site, so there is always someone to check out.
 */
function buildVisits(staff, put, log) {
  const now = Date.now();
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  let count = 0;
  const add = (office, receptionist, arrivedMs, onSite) => {
    const traffic = TRAFFIC[office.id];
    const formId = weighted(Object.keys(traffic.forms), Object.values(traffic.forms));
    const template = FORMS.find((item) => item.id === formId);
    const form = office.id === "seed-westlands" && template.id === "seed-visitor" ? { ...template, ...WESTLANDS_VISITOR } : template;
    const answers = answersFor(form, visitor());
    const facts = visitFacts(answers);
    const [shortest, longest] = STAY[template.id];
    const leftMs = arrivedMs + (shortest + random() ** 1.6 * (longest - shortest)) * 60_000;
    // Now and then someone leaves without being checked out.
    const stillIn = onSite || leftMs > now || random() < 0.03;
    const arrived = Timestamp.fromMillis(arrivedMs);
    const departed = stillIn ? null : Timestamp.fromMillis(leftMs);
    const id = `seed-visit-${String(++count).padStart(4, "0")}`;
    const by = { uid: receptionist.uid, name: receptionist.name };
    put("visits", id, {
      officeId: office.id, officeName: office.name, formId: template.id, formName: form.name, ...facts, answers,
      status: stillIn ? "in" : "out", arrivedAt: arrived, departedAt: departed, checkedInBy: by, checkedOutBy: stillIn ? null : by,
    });
    const where = { targetId: id, officeId: office.id, officeName: office.name };
    log(arrived, receptionist, "visit", "visit.check_in", `Checked in ${facts.visitorName}`, { ...where, changes: [`Form: ${form.name}`] });
    if (departed) log(departed, receptionist, "visit", "visit.check_out", `Checked out ${facts.visitorName}`, where);
  };

  for (let day = VISIT_DAYS; day >= 0; day--) {
    const dayStart = midnight - day * 24 * HOUR;
    const weekday = new Date(dayStart).getDay();
    if (weekday === 0) continue;
    for (const [index, office] of OFFICES.entries()) {
      // Busier in recent weeks, so the comparison with the previous period shows growth.
      const growth = 0.7 + 0.5 * (1 - day / VISIT_DAYS);
      const expected = TRAFFIC[office.id].perDay * growth * (weekday === 6 ? 0.3 : 1) * (0.6 + random() * 0.8);
      for (let slot = 0; slot < Math.round(expected); slot++) {
        const arrivedMs = dayStart + arrivalHour() * HOUR;
        if (arrivedMs < now - 5 * 60_000) add(office, staff[index], arrivedMs, false);
      }
    }
  }
  for (const [index, office] of OFFICES.entries()) {
    for (const minutesAgo of [12, 38]) add(office, staff[index], now - (minutesAgo + index * 3) * 60_000, true);
  }
  return count;
}

async function commit(writes) {
  for (let index = 0; index < writes.length; index += 400) {
    const batch = db.batch();
    for (const [ref, data] of writes.slice(index, index + 400)) batch.set(ref, data);
    await batch.commit();
  }
}

/** Queues writes tagged as demo data, plus a helper that queues matching log entries. */
function writer(prefix) {
  const writes = [];
  const put = (collection, id, data) => writes.push([db.collection(collection).doc(id), { ...data, seed: true }]);
  let logCount = 0;
  const log = (time, actor, category, action, summary, extra = {}) =>
    put("logs", `${prefix}-${String(++logCount).padStart(5, "0")}`, {
      at: time, category, action, summary, changes: [], targetId: null, officeId: null, officeName: null,
      actor: { uid: actor.uid, name: actor.name, email: actor.email, role: actor.role },
      ...extra,
    });
  return { writes, put, log, logs: () => logCount };
}

/** Replaces only the demo visits (and their log entries), leaving everything else as it is. */
async function refreshVisits() {
  const users = await db.collection("users").where("seed", "==", true).get();
  const staff = RECEPTIONISTS.map((person) => {
    const doc = users.docs.find((item) => item.get("email") === person.email);
    return doc && { uid: doc.id, name: doc.get("name"), email: person.email, role: "receptionist" };
  });
  if (staff.some((person) => !person)) {
    console.error("The demo receptionists are missing. Run the full seed first.");
    process.exit(1);
  }
  await removeAll(db.collection("visits").where("seed", "==", true), "old demo visits");
  const logs = await db.collection("logs").where("seed", "==", true).get();
  const visitLogs = logs.docs.filter((doc) => doc.get("category") === "visit");
  for (let index = 0; index < visitLogs.length; index += 400) {
    const batch = db.batch();
    for (const doc of visitLogs.slice(index, index + 400)) batch.delete(doc.ref);
    await batch.commit();
  }
  const { writes, put, log, logs: logCount } = writer("seed-visitlog");
  const count = buildVisits(staff, put, log);
  await commit(writes);
  console.log(`Created ${count} demo visits and ${logCount()} log entries.`);
}

async function seed() {
  if (!(await db.collection("offices").where("seed", "==", true).limit(1).get()).empty) {
    console.error("Demo data already exists. Run with --clean first to start over.");
    process.exit(1);
  }
  const now = Date.now();
  const at = (hoursAgo) => Timestamp.fromMillis(now - hoursAgo * HOUR);
  const setup = at((VISIT_DAYS + 2) * 24);

  // The first administrator, if there is one, is shown as the person who did the setup.
  const adminDoc = (await db.collection("users").where("role", "==", "admin").limit(1).get()).docs[0];
  const admin = adminDoc
    ? { uid: adminDoc.id, name: adminDoc.get("name"), email: adminDoc.get("email"), role: "admin" }
    : { uid: "seed", name: "Demo setup", email: "", role: "admin" };

  const { writes, put, log } = writer("seed-log");
  const stamp = (time, actor) => ({ updatedAt: time, updatedBy: { uid: actor.uid, name: actor.name } });

  for (const office of OFFICES) {
    put("offices", office.id, { name: office.name, location: office.location, createdAt: setup, updatedAt: setup });
    log(setup, admin, "office", "office.create", `Created office “${office.name}”`, { officeId: office.id, officeName: office.name });
  }
  for (const form of FORMS) {
    const { id, ...data } = form;
    put("forms", id, { ...data, createdAt: setup, ...stamp(setup, admin) });
    log(setup, admin, "form", "form.create", `Created form “${form.name}”`, {
      targetId: id,
      changes: [`${form.fields.length} fields`, ...form.officeIds.map((item) => `Assigned to ${officeName(item)}`)],
    });
  }

  const password = randomBytes(9).toString("base64url");
  const staff = [];
  for (const person of RECEPTIONISTS) {
    const account = await auth.createUser({ email: person.email, password, displayName: person.name });
    await auth.setCustomUserClaims(account.uid, { role: "receptionist" });
    const actor = { uid: account.uid, name: person.name, email: person.email, role: "receptionist", officeId: person.officeId };
    staff.push(actor);
    put("users", account.uid, {
      name: person.name, email: person.email, role: "receptionist", officeId: person.officeId,
      disabled: false, createdAt: setup, createdBy: admin.uid,
    });
    log(setup, admin, "receptionist", "receptionist.create", `Created receptionist ${person.name} (${person.email})`, {
      targetId: account.uid, officeId: person.officeId, officeName: officeName(person.officeId),
      changes: [`Assigned to ${officeName(person.officeId)}`],
    });
  }

  const brian = staff[1];
  put("formOverrides", "seed-visitor__seed-westlands", { ...WESTLANDS_VISITOR, ...stamp(at(9 * 24), brian) });
  log(at(9 * 24), brian, "form", "form.office_customise", "Customised form “Visitor check-in” for Westlands Branch", {
    targetId: "seed-visitor", officeId: "seed-westlands", officeName: "Westlands Branch",
    changes: ["Changed the description", "Added field “Vehicle registration” (Short text)"],
  });

  await commit(writes);

  // Visits are written separately so `--visits` can replace them on their own later.
  const visits = writer("seed-visitlog");
  const visitCount = buildVisits(staff, visits.put, visits.log);
  await commit(visits.writes);

  console.log(`Created ${OFFICES.length} offices, ${FORMS.length} forms, ${RECEPTIONISTS.length} receptionists, ${visitCount} visits and their log entries.`);
  console.log("\nDemo receptionist sign-ins (password is the same for all three):");
  for (const person of RECEPTIONISTS) console.log(`  ${person.email}  —  ${officeName(person.officeId)}`);
  console.log(`  Password: ${password}`);
  console.log("\nRemove everything again with: npm run seed:clean");
}

await (process.argv.includes("--clean") ? clean() : process.argv.includes("--visits") ? refreshVisits() : seed());

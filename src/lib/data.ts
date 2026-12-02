import "server-only";
import { io } from "next/cache";
import { Timestamp, type DocumentData, type DocumentSnapshot } from "firebase-admin/firestore";
import { db } from "./firebase-admin";
import { detectRole, visitFacts, visitorKey } from "./visit-roles";
import type {
  Answer,
  FormField,
  LogCategory,
  LogEntry,
  Office,
  OfficeVersion,
  Person,
  Role,
  Visit,
  VisitorForm,
} from "./types";

const iso = (value: unknown): string | null =>
  value instanceof Timestamp ? value.toDate().toISOString() : null;

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

export function toOffice(doc: DocumentSnapshot): Office {
  const data = doc.data() ?? {};
  return {
    id: doc.id,
    name: data.name ?? "",
    location: data.location ?? "",
    createdAt: iso(data.createdAt),
  };
}

export function toForm(doc: DocumentSnapshot): VisitorForm {
  const data = doc.data() ?? {};
  return {
    id: doc.id,
    name: data.name ?? "",
    description: data.description ?? "",
    fields: (data.fields ?? []) as FormField[],
    officeIds: data.officeIds ?? [],
    active: data.active !== false,
    updatedAt: iso(data.updatedAt),
    updatedByName: data.updatedBy?.name ?? null,
    customised: false,
  };
}

export const OFFICE_VERSIONS = "formOverrides";
export const officeVersionId = (formId: string, officeId: string) => `${formId}__${officeId}`;

export function toOfficeVersion(doc: DocumentSnapshot): OfficeVersion {
  const data = doc.data() ?? {};
  return {
    formId: data.formId ?? "",
    officeId: data.officeId ?? "",
    name: data.name ?? "",
    description: data.description ?? "",
    fields: (data.fields ?? []) as FormField[],
    updatedAt: iso(data.updatedAt),
    updatedByName: data.updatedBy?.name ?? null,
  };
}

/** The form as an office sees it: its own version when it has one, otherwise the template. */
export function applyOfficeVersion(template: VisitorForm, version: OfficeVersion | null | undefined): VisitorForm {
  if (!version) return template;
  return {
    ...template,
    name: version.name,
    description: version.description,
    fields: version.fields,
    updatedAt: version.updatedAt,
    updatedByName: version.updatedByName,
    customised: true,
  };
}

function toVisit(id: string, data: DocumentData): Visit {
  const answers: Answer[] = data.answers ?? [];
  // Visits recorded before these facts were stored get them worked out from the answer labels.
  const derived = visitFacts(answers.map((answer) => detectRole(answer.label)), answers);
  return {
    id,
    officeId: data.officeId ?? "",
    officeName: data.officeName ?? "",
    formName: data.formName ?? "",
    visitorName: data.visitorName ?? derived.visitorName,
    visitorKey: data.visitorKey ?? visitorKey(data.visitorName ?? derived.visitorName),
    reason: data.reason ?? derived.reason,
    company: data.company ?? derived.company,
    host: data.host ?? derived.host,
    answers,
    arrivedAt: iso(data.arrivedAt) ?? new Date(0).toISOString(),
    departedAt: iso(data.departedAt),
    checkedInByName: data.checkedInBy?.name ?? null,
    checkedOutByName: data.checkedOutBy?.name ?? null,
  };
}

export async function listOffices(): Promise<Office[]> {
  const snapshot = await db().collection("offices").get();
  return snapshot.docs.map(toOffice).sort(byName);
}

export async function getOffice(id: string): Promise<Office | null> {
  const doc = await db().collection("offices").doc(id).get();
  return doc.exists ? toOffice(doc) : null;
}

/** Every form template. */
export async function listForms(): Promise<VisitorForm[]> {
  const snapshot = await db().collection("forms").get();
  return snapshot.docs.map(toForm).sort(byName);
}

/** Office versions of forms: all of them, or those of one office. */
export async function listOfficeVersions(officeId?: string): Promise<OfficeVersion[]> {
  const versions = db().collection(OFFICE_VERSIONS);
  const snapshot = await (officeId ? versions.where("officeId", "==", officeId).get() : versions.get());
  return snapshot.docs.map(toOfficeVersion);
}

/** The forms assigned to an office, each as that office sees it. */
export async function listOfficeForms(officeId: string): Promise<VisitorForm[]> {
  const [templates, versions] = await Promise.all([
    db().collection("forms").where("officeIds", "array-contains", officeId).get(),
    listOfficeVersions(officeId),
  ]);
  return templates.docs
    .map((doc) => applyOfficeVersion(toForm(doc), versions.find((version) => version.formId === doc.id)))
    .sort(byName);
}

export async function getForm(id: string): Promise<VisitorForm | null> {
  const doc = await db().collection("forms").doc(id).get();
  return doc.exists ? toForm(doc) : null;
}

/** One form as an office sees it, or null when the form is not assigned to that office. */
export async function getOfficeForm(id: string, officeId: string): Promise<VisitorForm | null> {
  const [template, version] = await Promise.all([
    getForm(id),
    db().collection(OFFICE_VERSIONS).doc(officeVersionId(id, officeId)).get(),
  ]);
  if (!template || !template.officeIds.includes(officeId)) return null;
  return applyOfficeVersion(template, version.exists ? toOfficeVersion(version) : null);
}

export async function listPeople(role: Role): Promise<Person[]> {
  const snapshot = await db().collection("users").where("role", "==", role).get();
  return snapshot.docs
    .map((doc) => {
      const data = doc.data();
      return {
        uid: doc.id,
        role,
        name: data.name ?? "",
        email: data.email ?? "",
        officeId: data.officeId ?? null,
        disabled: data.disabled === true,
        createdAt: iso(data.createdAt),
      };
    })
    .sort(byName);
}

export const listReceptionists = () => listPeople("receptionist");

/** The current time, read at request time (never baked into a prerendered shell). */
export async function currentTime(): Promise<number> {
  await io();
  return Date.now();
}

export const VISIT_PAGE_LIMIT = 500;

/**
 * Visits that arrived within the last `days` days, newest first. The office filter is applied
 * after the query so the only index needed is the automatic one on `arrivedAt`.
 */
export async function listVisits(options: { days: number; officeId?: string; limit?: number }): Promise<Visit[]> {
  const limit = options.limit ?? VISIT_PAGE_LIMIT;
  await io(); // the current time is request-time data, never part of a prerendered shell
  const since = Timestamp.fromMillis(Date.now() - options.days * 24 * 60 * 60 * 1000);
  const snapshot = await db()
    .collection("visits")
    .where("arrivedAt", ">=", since)
    .orderBy("arrivedAt", "desc")
    .limit(limit * 4)
    .get();
  return snapshot.docs
    .map((doc) => toVisit(doc.id, doc.data()))
    .filter((visit) => !options.officeId || visit.officeId === options.officeId)
    .slice(0, limit);
}

/** Every visit by one visitor (matched by name), newest first. */
export async function listVisitorHistory(key: string, officeId?: string): Promise<Visit[]> {
  const snapshot = await db().collection("visits").where("visitorKey", "==", key).limit(1000).get();
  return snapshot.docs
    .map((doc) => toVisit(doc.id, doc.data()))
    .filter((visit) => !officeId || visit.officeId === officeId)
    .sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt));
}

/** Visitors who have checked in and not yet checked out, newest first. */
export async function listOnSite(officeId?: string): Promise<Visit[]> {
  let query = db().collection("visits").where("status", "==", "in");
  if (officeId) query = query.where("officeId", "==", officeId);
  const snapshot = await query.get();
  return snapshot.docs
    .map((doc) => toVisit(doc.id, doc.data()))
    .sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt));
}

export const LOG_PAGE_SIZE = 50;
const LOG_SCAN_CHUNK = 200;
const LOG_SCAN_CHUNKS = 5;

function toLog(doc: DocumentSnapshot): LogEntry {
  const data = doc.data() ?? {};
  return {
    id: doc.id,
    at: iso(data.at)!,
    category: data.category,
    action: data.action ?? "",
    actorName: data.actor?.name ?? "Unknown",
    actorEmail: data.actor?.email ?? "",
    actorRole: data.actor?.role ?? "receptionist",
    officeId: data.officeId ?? null,
    officeName: data.officeName ?? null,
    summary: data.summary ?? "",
    changes: data.changes ?? [],
  };
}

/**
 * Activity log, newest first, paged by timestamp. A category filter is applied while scanning
 * (bounded per request) so no composite index is needed; `nextBefore` continues the scan.
 */
export async function listLogs(options: {
  before?: string;
  category?: LogCategory;
  limit?: number;
}): Promise<{ entries: LogEntry[]; nextBefore: string | null }> {
  const limit = options.limit ?? LOG_PAGE_SIZE;
  const beforeMs = options.before ? Date.parse(options.before) : NaN;
  let cursor = Number.isFinite(beforeMs) ? Timestamp.fromMillis(beforeMs) : null;
  const entries: LogEntry[] = [];
  for (let chunk = 0; chunk < LOG_SCAN_CHUNKS; chunk++) {
    let query = db().collection("logs").orderBy("at", "desc");
    if (cursor) query = query.startAfter(cursor);
    const size = options.category ? LOG_SCAN_CHUNK : limit + 1;
    const snapshot = await query.limit(size).get();
    for (const doc of snapshot.docs) {
      cursor = doc.get("at");
      if (options.category && doc.get("category") !== options.category) continue;
      if (entries.length === limit) return { entries, nextBefore: entries[limit - 1].at };
      entries.push(toLog(doc));
    }
    if (snapshot.size < size) return { entries, nextBefore: null };
    if (!options.category) break;
  }
  // Scan budget used up: let the reader continue from where the scan stopped.
  return { entries, nextBefore: cursor ? cursor.toDate().toISOString() : null };
}

export async function countCollection(
  name: "offices" | "forms",
): Promise<number> {
  return (await db().collection(name).count().get()).data().count;
}

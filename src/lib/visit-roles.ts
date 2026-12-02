import type { Answer, FormField } from "./types";

/** What a form field means for the visitor log and reports. */
export const FIELD_ROLES = [
  { id: "name", label: "Visitor name" },
  { id: "reason", label: "Reason for visit" },
  { id: "company", label: "Company" },
  { id: "host", label: "Person being visited" },
] as const;

export type FieldRole = (typeof FIELD_ROLES)[number]["id"];

const PATTERNS: [FieldRole, RegExp][] = [
  ["reason", /\b(reason|purpose)\b/i],
  ["host", /\b(host|visiting|recipient|meeting with|here to see)\b/i],
  ["company", /\b(company|organi[sz]ation|employer|courier|firm)\b/i],
  ["name", /\bname\b/i],
];

/** Guesses a field's role from its label, e.g. "Purpose of visit" is the reason. */
export function detectRole(label: string): FieldRole | null {
  return PATTERNS.find(([, pattern]) => pattern.test(label))?.[0] ?? null;
}

/** The role a field plays: the one chosen in the form builder, otherwise the one its label suggests. */
export function effectiveRole(field: Pick<FormField, "label" | "role">): FieldRole | null {
  if (field.role === "none") return null;
  return field.role ?? detectRole(field.label);
}

/** Visitors are matched across visits by name, ignoring case, accents and extra spaces. */
export function visitorKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, 100);
}

export type VisitFacts = { visitorName: string; visitorKey: string; reason: string; company: string; host: string };

/** Pulls the name, reason, company and host out of a visit's answers. */
export function visitFacts(roles: (FieldRole | null)[], answers: Answer[]): VisitFacts {
  const first = (role: FieldRole) =>
    answers.find((answer, index) => roles[index] === role && answer.value)?.value.slice(0, 200) ?? "";
  const visitorName = (first("name") || answers.find((answer) => answer.value)?.value || "Visitor").slice(0, 100);
  return {
    visitorName,
    visitorKey: visitorKey(visitorName),
    reason: first("reason"),
    company: first("company"),
    host: first("host"),
  };
}

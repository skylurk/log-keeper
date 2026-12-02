// Works out a visit's name, reason, company and host from its answer labels.
// Mirrors src/lib/visit-roles.ts (which the app uses); keep the two in step.
const PATTERNS = [
  ["reason", /\b(reason|purpose)\b/i],
  ["host", /\b(host|visiting|recipient|meeting with|here to see)\b/i],
  ["company", /\b(company|organi[sz]ation|employer|courier|firm)\b/i],
  ["name", /\bname\b/i],
];
const roleOf = (label) => PATTERNS.find(([, pattern]) => pattern.test(label))?.[0] ?? null;

export const visitorKey = (name) =>
  name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 100);

export function visitFacts(answers) {
  const first = (role) => answers.find((answer) => roleOf(answer.label) === role && answer.value)?.value.slice(0, 200) ?? "";
  const visitorName = (first("name") || answers.find((answer) => answer.value)?.value || "Visitor").slice(0, 100);
  return { visitorName, visitorKey: visitorKey(visitorName), reason: first("reason"), company: first("company"), host: first("host") };
}

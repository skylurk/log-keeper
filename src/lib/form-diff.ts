import { FIELD_TYPES, type FormField } from "./types";

type FormShape = {
  name: string;
  description: string;
  fields: FormField[];
  officeIds: string[];
  active: boolean;
};

const typeLabel = (id: string) => FIELD_TYPES.find((type) => type.id === id)?.label ?? id;

/** Human-readable list of what changed between two versions of a form, for the activity log. */
export function describeFormChanges(
  before: FormShape,
  after: FormShape,
  officeName: (id: string) => string,
): string[] {
  const changes: string[] = [];
  if (before.name !== after.name) changes.push(`Renamed “${before.name}” to “${after.name}”`);
  if (before.description !== after.description) changes.push("Changed the description");
  if (before.active !== after.active) changes.push(after.active ? "Activated the form" : "Deactivated the form");

  const previous = new Map(before.fields.map((field) => [field.id, field]));
  const next = new Map(after.fields.map((field) => [field.id, field]));
  for (const field of after.fields) {
    const old = previous.get(field.id);
    if (!old) {
      changes.push(`Added field “${field.label}” (${typeLabel(field.type)})`);
      continue;
    }
    if (old.label !== field.label) changes.push(`Renamed field “${old.label}” to “${field.label}”`);
    if (old.type !== field.type) {
      changes.push(`Changed “${field.label}” from ${typeLabel(old.type)} to ${typeLabel(field.type)}`);
    }
    if (old.required !== field.required) {
      changes.push(`Made “${field.label}” ${field.required ? "required" : "optional"}`);
    }
    if ((old.role ?? "auto") !== (field.role ?? "auto")) {
      changes.push(`Changed how reports use “${field.label}”`);
    }
    if ((old.options ?? []).join("\n") !== (field.options ?? []).join("\n") && field.type === "select") {
      changes.push(`Changed the options of “${field.label}”`);
    }
  }
  for (const field of before.fields) {
    if (!next.has(field.id)) changes.push(`Removed field “${field.label}”`);
  }
  const shared = after.fields.filter((field) => previous.has(field.id)).map((field) => field.id);
  const sharedBefore = before.fields.filter((field) => next.has(field.id)).map((field) => field.id);
  if (shared.join() !== sharedBefore.join()) changes.push("Reordered the fields");

  for (const id of after.officeIds) {
    if (!before.officeIds.includes(id)) changes.push(`Assigned to ${officeName(id)}`);
  }
  for (const id of before.officeIds) {
    if (!after.officeIds.includes(id)) changes.push(`Unassigned from ${officeName(id)}`);
  }
  return changes;
}

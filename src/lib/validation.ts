import { z } from "zod";
import { FIELD_TYPES, type FormField } from "./types";

const fieldTypeIds = FIELD_TYPES.map((type) => type.id) as [string, ...string[]];
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/, "Invalid identifier.");

export const officeSchema = z.object({
  name: z.string().trim().min(1, "Enter an office name.").max(100),
  location: z.string().trim().max(200).default(""),
});

const fieldSchema = z
  .object({
    id,
    label: z.string().trim().min(1, "Give every field a label.").max(100),
    type: z.enum(fieldTypeIds),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
    role: z.enum(["name", "reason", "company", "host", "none"]).optional(),
  })
  .refine((field) => field.type !== "select" || (field.options?.length ?? 0) >= 1, {
    message: "Give every dropdown field at least one option.",
  });

export const formSchema = z.object({
  name: z.string().trim().min(1, "Enter a form name.").max(100),
  description: z.string().trim().max(300).default(""),
  fields: z
    .array(fieldSchema)
    .min(1, "Add at least one field.")
    .max(40, "A form can have at most 40 fields.")
    .refine((fields) => new Set(fields.map((field) => field.id)).size === fields.length, {
      message: "Field identifiers must be unique.",
    }),
  officeIds: z.array(id).max(200).default([]),
  active: z.boolean().default(true),
});

export type FormInput = z.infer<typeof formSchema>;

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(200);
export const passwordSchema = z
  .string()
  .min(8, "Use a password of at least 8 characters.")
  .max(200);
export const nameSchema = z.string().trim().min(1, "Enter a name.").max(100);

export const personCreateSchema = z
  .object({
    role: z.enum(["admin", "receptionist"]),
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    officeId: id.optional(),
  })
  .refine((person) => person.role === "admin" || Boolean(person.officeId), {
    message: "Choose an office for the receptionist.",
  });

export const personUpdateSchema = z.object({ name: nameSchema, officeId: id.optional() });

export const idSchema = id;

export const firstError = (error: z.ZodError) => error.issues[0]?.message ?? "Check the form and try again.";

/** Validates one visitor answer against its field. Returns the cleaned value or throws a message. */
export function cleanAnswer(field: FormField, raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) {
    if (field.required) throw new Error(`${field.label} is required.`);
    return "";
  }
  if (value.length > (field.type === "textarea" ? 2000 : 300)) throw new Error(`${field.label} is too long.`);
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new Error(`${field.label} must be a valid email address.`);
  }
  if (
    field.type === "number" &&
    (!/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))
  ) {
    throw new Error(`${field.label} must be a number.`);
  }
  if (field.type === "date") {
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value;
    if (!valid) throw new Error(`${field.label} must be a date.`);
  }
  if (field.type === "select" && !(field.options ?? []).includes(value)) {
    throw new Error(`Choose one of the options for ${field.label}.`);
  }
  return value;
}

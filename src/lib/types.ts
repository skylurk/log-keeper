export type Role = "admin" | "receptionist";

export type AppUser = {
  uid: string;
  email: string;
  name: string;
  role: Role;
  officeId: string | null;
};

export const FIELD_TYPES = [
  { id: "text", label: "Short text" },
  { id: "textarea", label: "Long text" },
  { id: "email", label: "Email" },
  { id: "tel", label: "Phone" },
  { id: "number", label: "Number" },
  { id: "date", label: "Date" },
  { id: "select", label: "Dropdown" },
] as const;

export type FieldType = (typeof FIELD_TYPES)[number]["id"];

export type FormField = {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  options?: string[];
  /** How reports use this field. Unset means "work it out from the label". */
  role?: "name" | "reason" | "company" | "host" | "none";
};

export type Office = {
  id: string;
  name: string;
  location: string;
  createdAt: string | null;
};

export type VisitorForm = {
  id: string;
  name: string;
  description: string;
  fields: FormField[];
  officeIds: string[];
  active: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
  /** True when this is an office's own version of the form rather than the shared template. */
  customised: boolean;
};

/** An office's own version of a template: it replaces the template's name, description and fields there. */
export type OfficeVersion = {
  formId: string;
  officeId: string;
  name: string;
  description: string;
  fields: FormField[];
  updatedAt: string | null;
  updatedByName: string | null;
};

export type Person = {
  uid: string;
  role: Role;
  name: string;
  email: string;
  officeId: string | null;
  disabled: boolean;
  createdAt: string | null;
};

export type Answer = { label: string; value: string };

export type Receptionist = Person;

export type Visit = {
  id: string;
  officeId: string;
  officeName: string;
  formName: string;
  visitorName: string;
  /** Normalised name used to find the same visitor's other visits. */
  visitorKey: string;
  reason: string;
  company: string;
  host: string;
  answers: Answer[];
  arrivedAt: string;
  departedAt: string | null;
  checkedInByName: string | null;
  checkedOutByName: string | null;
};

export const LOG_CATEGORIES = [
  { id: "auth", label: "Sign-ins" },
  { id: "office", label: "Offices" },
  { id: "form", label: "Forms" },
  { id: "receptionist", label: "Receptionists" },
  { id: "admin", label: "Administrators" },
  { id: "visit", label: "Visits" },
  { id: "profile", label: "Profile" },
] as const;

export type LogCategory = (typeof LOG_CATEGORIES)[number]["id"];

export type LogEntry = {
  id: string;
  at: string;
  category: LogCategory;
  action: string;
  actorName: string;
  actorEmail: string;
  actorRole: Role;
  officeId: string | null;
  officeName: string | null;
  summary: string;
  changes: string[];
};

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

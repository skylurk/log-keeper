"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Building2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { resetOfficeForm, saveForm } from "@/app/actions/forms";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { FIELD_TYPES, type FieldType, type FormField, type Office, type VisitorForm } from "@/lib/types";
import { detectRole, FIELD_ROLES } from "@/lib/visit-roles";

const newId = () => crypto.randomUUID().replaceAll("-", "");
const newField = (): FormField => ({ id: newId(), label: "", type: "text", required: false });

const STARTER_FIELDS = (): FormField[] => [
  { id: newId(), label: "Full name", type: "text", required: true },
  { id: newId(), label: "Reason for visiting", type: "textarea", required: true },
];

export function FormBuilder({
  form,
  offices,
  isAdmin,
  office,
  officeVersions,
}: {
  form: VisitorForm | null;
  offices: Office[];
  isAdmin: boolean;
  /** Set when editing one office's version of the form instead of the shared template. */
  office: { id: string; name: string } | null;
  /** Offices that already have their own version of this template. */
  officeVersions: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState(form?.name ?? "");
  const [description, setDescription] = useState(form?.description ?? "");
  const [fields, setFields] = useState<FormField[]>(() => form?.fields ?? STARTER_FIELDS());
  const [officeIds, setOfficeIds] = useState<string[]>(form?.officeIds ?? []);
  const [active, setActive] = useState(form?.active ?? true);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const editsTemplate = isAdmin && !office;

  function handleReset() {
    if (!form || !office) return;
    startTransition(async () => {
      const result = await resetOfficeForm(form.id, office.id);
      if (result.ok) {
        toast.success(`${office.name} is back on the standard form`);
        router.push("/forms");
      } else setError(result.error);
    });
  }

  const updateField = (id: string, patch: Partial<FormField>) =>
    setFields((current) => current.map((field) => (field.id === id ? { ...field, ...patch } : field)));
  const moveField = (index: number, offset: number) =>
    setFields((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(index + offset, 0, moved);
      return next;
    });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const payload = {
      name,
      description,
      active,
      officeIds,
      fields: fields.map((field) => ({
        ...field,
        options:
          field.type === "select" ? (field.options ?? []).map((option) => option.trim()).filter(Boolean) : undefined,
      })),
    };
    startTransition(async () => {
      const result = await saveForm(form?.id ?? null, payload, office?.id ?? null);
      if (result.ok) {
        toast.success(form ? "Form saved" : "Form created");
        if (!form) {
          // The router keeps this page's state while it is hidden, so clear it for the next new form.
          setName("");
          setDescription("");
          setFields(STARTER_FIELDS());
          setOfficeIds([]);
          setActive(true);
        }
        router.push("/forms");
      } else setError(result.error);
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <PageHeader
        title={!form ? "New form" : office ? `Edit form for ${office.name}` : "Edit form"}
        description={
          office
            ? `Changes apply to ${office.name} only. Other offices keep their own version. Every edit is logged.`
            : "Choose the questions visitors answer and the offices that use this form."
        }
      >
        <Button variant="outline" asChild>
          <Link href="/forms">
            <ArrowLeft /> Back
          </Link>
        </Button>
        {office && form?.customised ? (
          <Button type="button" variant="outline" disabled={pending} onClick={handleReset}>
            <RotateCcw /> Reset to standard
          </Button>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : form ? "Save changes" : "Create form"}
        </Button>
      </PageHeader>

      {error ? (
        <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {office ? (
        <p className="mb-4 flex items-start gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <Building2 className="mt-0.5 size-4 shrink-0" />
          {form?.customised
            ? `${office.name} uses its own version of this form. Reset to standard to go back to the shared template.`
            : `${office.name} currently uses the standard form. Saving a change here gives it its own version.`}
        </p>
      ) : null}

      <div className={editsTemplate ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" : "grid max-w-3xl gap-6"}>
        <div className="grid min-w-0 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="form-name">Form name</Label>
                <Input
                  id="form-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={100}
                  placeholder="Visitor check-in"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="form-description">Description</Label>
                <Textarea
                  id="form-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={300}
                  rows={2}
                  placeholder="When should the receptionist use this form? (optional)"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Fields</CardTitle>
              <CardDescription>
Tell reports which field is the visitor’s name and which is the reason for the visit. Left on Automatic, this is worked out from the label.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {fields.map((field, index) => (
                <div key={field.id} className="grid gap-3 rounded-lg border bg-muted/30 p-3">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_12rem]">
                    <div className="grid gap-2">
                      <Label htmlFor={`label-${field.id}`}>Label</Label>
                      <Input
                        id={`label-${field.id}`}
                        value={field.label}
                        onChange={(event) => updateField(field.id, { label: event.target.value })}
                        maxLength={100}
                        placeholder="Question or field name"
                        required
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor={`type-${field.id}`}>Type</Label>
                      <Select
                        value={field.type}
                        onValueChange={(value) => updateField(field.id, { type: value as FieldType })}
                      >
                        <SelectTrigger id={`type-${field.id}`} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FIELD_TYPES.map((type) => (
                            <SelectItem key={type.id} value={type.id}>
                              {type.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor={`role-${field.id}`}>Used in reports as</Label>
                      <Select
                        value={field.role ?? "auto"}
                        onValueChange={(value) =>
                          updateField(field.id, { role: value === "auto" ? undefined : (value as FormField["role"]) })
                        }
                      >
                        <SelectTrigger id={`role-${field.id}`} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">
                            Automatic
                            {detectRole(field.label)
                              ? `: ${FIELD_ROLES.find((role) => role.id === detectRole(field.label))?.label}`
                              : ""}
                          </SelectItem>
                          {FIELD_ROLES.map((role) => (
                            <SelectItem key={role.id} value={role.id}>
                              {role.label}
                            </SelectItem>
                          ))}
                          <SelectItem value="none">Not used</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {field.type === "select" ? (
                    <div className="grid gap-2">
                      <Label htmlFor={`options-${field.id}`}>Options, one per line</Label>
                      <Textarea
                        id={`options-${field.id}`}
                        value={(field.options ?? []).join("\n")}
                        onChange={(event) => updateField(field.id, { options: event.target.value.split("\n") })}
                        rows={3}
                        placeholder={"Meeting\nDelivery\nInterview"}
                        required
                      />
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="font-normal">
                      <Switch
                        checked={field.required}
                        onCheckedChange={(checked) => updateField(field.id, { required: checked })}
                      />
                      Required
                    </Label>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move ${field.label || "field"} up`}
                        disabled={index === 0}
                        onClick={() => moveField(index, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move ${field.label || "field"} down`}
                        disabled={index === fields.length - 1}
                        onClick={() => moveField(index, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${field.label || "field"}`}
                        disabled={fields.length === 1}
                        onClick={() => setFields((current) => current.filter((item) => item.id !== field.id))}
                      >
                        <Trash2 className="text-destructive" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                className="justify-self-start"
                disabled={fields.length >= 40}
                onClick={() => setFields((current) => [...current, newField()])}
              >
                <Plus /> Add field
              </Button>
            </CardContent>
          </Card>
        </div>

        {editsTemplate ? (
          <div className="grid gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Offices</CardTitle>
                <CardDescription>
                  The selected offices use this form. Editing it for one office gives that office its own version.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                {offices.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No offices yet.{" "}
                    <Link href="/offices" className="text-primary underline-offset-4 hover:underline">
                      Set one up
                    </Link>{" "}
                    to assign this form.
                  </p>
                ) : (
                  offices.map((office) => (
                    <Label key={office.id} className="font-normal">
                      <Checkbox
                        checked={officeIds.includes(office.id)}
                        onCheckedChange={(checked) =>
                          setOfficeIds((current) =>
                            checked === true ? [...current, office.id] : current.filter((id) => id !== office.id),
                          )
                        }
                      />
                      <span className="truncate">{office.name}</span>
                    </Label>
                  ))
                )}
              </CardContent>
            </Card>
            {officeVersions.length ? (
              <Card>
                <CardHeader>
                  <CardTitle>Office versions</CardTitle>
                  <CardDescription>
                    These offices use their own version, so changes to this template do not reach them.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2 text-sm">
                  {officeVersions.map((item) => (
                    <Link
                      key={item.id}
                      href={`/forms/${form?.id}?office=${item.id}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {item.name}
                    </Link>
                  ))}
                </CardContent>
              </Card>
            ) : null}
            <Card>
              <CardHeader>
                <CardTitle>Status</CardTitle>
                <CardDescription>Inactive forms are hidden from the check-in desk.</CardDescription>
              </CardHeader>
              <CardContent>
                <Label className="font-normal">
                  <Switch checked={active} onCheckedChange={setActive} />
                  {active ? "Active" : "Inactive"}
                </Label>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </form>
  );
}

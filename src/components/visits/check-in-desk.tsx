"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ClipboardList, LogOut, UserRoundPlus } from "lucide-react";
import { toast } from "sonner";
import { checkIn, checkOut } from "@/app/actions/visits";
import { LocalTime } from "@/components/local-time";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormField, Office, Visit, VisitorForm } from "@/lib/types";

export function CheckInDesk({
  office,
  offices,
  forms,
  onSite,
  isAdmin,
}: {
  office: Office;
  offices: Office[];
  forms: VisitorForm[];
  onSite: Visit[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [formId, setFormId] = useState(forms[0]?.id ?? "");
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const form = forms.find((item) => item.id === formId) ?? forms[0];

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    setError("");
    startTransition(async () => {
      const result = await checkIn({ officeId: office.id, formId: form.id, values });
      if (result.ok) {
        toast.success("Visitor checked in");
        setValues({});
      } else setError(result.error);
    });
  }

  function handleCheckOut(visit: Visit) {
    setCheckingOut(visit.id);
    startTransition(async () => {
      const result = await checkOut(visit.id);
      if (result.ok) toast.success(`${visit.visitorName} checked out`);
      else toast.error(result.error);
      setCheckingOut(null);
    });
  }

  return (
    <>
      <PageHeader title="Check-in desk" description={`Checking visitors in at ${office.name}.`}>
        {isAdmin && offices.length > 1 ? (
          <Select value={office.id} onValueChange={(id) => router.push(`/check-in?office=${id}`)}>
            <SelectTrigger aria-label="Office" className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {offices.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </PageHeader>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {form ? (
          <Card>
            <CardHeader>
              <CardTitle>{form.name}</CardTitle>
              {form.description ? <CardDescription>{form.description}</CardDescription> : null}
              {forms.length > 1 ? (
                <CardAction>
                  <Select
                    value={form.id}
                    onValueChange={(id) => {
                      setFormId(id);
                      setValues({});
                      setError("");
                    }}
                  >
                    <SelectTrigger aria-label="Form" className="max-w-44 sm:max-w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {forms.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid gap-4">
                {form.fields.map((field) => (
                  <div key={field.id} className="grid gap-2">
                    <Label htmlFor={`answer-${field.id}`}>
                      {field.label}
                      {field.required ? <span className="text-destructive">*</span> : null}
                    </Label>
                    <AnswerInput
                      field={field}
                      value={values[field.id] ?? ""}
                      onChange={(value) => setValues((current) => ({ ...current, [field.id]: value }))}
                    />
                  </div>
                ))}
                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" size="lg" disabled={pending} className="sm:justify-self-start">
                  <UserRoundPlus /> {pending && !checkingOut ? "Checking in…" : "Check in visitor"}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            icon={ClipboardList}
            title="No form for this office"
            description={
              isAdmin
                ? "Assign an active form to this office to start checking visitors in."
                : "Ask an administrator to assign a check-in form to your office."
            }
          >
            {isAdmin ? (
              <Button asChild>
                <Link href="/forms">Go to forms</Link>
              </Button>
            ) : null}
          </EmptyState>
        )}

        <Card>
          <CardHeader>
            <CardTitle>On site now</CardTitle>
            <CardDescription>Check visitors out as they leave.</CardDescription>
            <CardAction>
              <Badge variant="secondary">{onSite.length}</Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            {onSite.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nobody is checked in right now.</p>
            ) : (
              <ul className="divide-y">
                {onSite.map((visit) => (
                  <li key={visit.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0 text-sm">
                      <p className="truncate font-medium">{visit.visitorName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        Arrived <LocalTime iso={visit.arrivedAt} />
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => handleCheckOut(visit)}
                      aria-label={`Check out ${visit.visitorName}`}
                    >
                      <LogOut /> {checkingOut === visit.id ? "…" : "Check out"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function AnswerInput({
  field,
  value,
  onChange,
}: {
  field: FormField;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `answer-${field.id}`;
  if (field.type === "textarea") {
    return (
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={field.required}
        maxLength={2000}
        rows={3}
      />
    );
  }
  if (field.type === "select") {
    return (
      <Select value={value} onValueChange={onChange} required={field.required}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Choose…" />
        </SelectTrigger>
        <SelectContent>
          {(field.options ?? []).map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  return (
    <Input
      id={id}
      type={field.type}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      required={field.required}
      maxLength={300}
      step={field.type === "number" ? "any" : undefined}
      autoComplete="off"
    />
  );
}

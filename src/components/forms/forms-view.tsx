"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ClipboardList, Ellipsis, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteForm, resetOfficeForm } from "@/app/actions/forms";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LocalTime } from "@/components/local-time";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Office, OfficeVersion, VisitorForm } from "@/lib/types";

export function FormsView({
  forms,
  offices,
  versions,
  isAdmin,
}: {
  forms: VisitorForm[];
  offices: Office[];
  versions: OfficeVersion[];
  isAdmin: boolean;
}) {
  const [deleting, setDeleting] = useState<VisitorForm | null>(null);
  const [pending, startTransition] = useTransition();
  const officeName = (id: string) => offices.find((office) => office.id === id)?.name;

  function handleDelete() {
    if (!deleting) return;
    startTransition(async () => {
      const result = await deleteForm(deleting.id);
      if (result.ok) {
        toast.success(`Deleted ${deleting.name}`);
        setDeleting(null);
      } else toast.error(result.error);
    });
  }

  const hasOwnVersion = (formId: string, officeId: string) =>
    versions.some((version) => version.formId === formId && version.officeId === officeId);

  function handleReset(form: VisitorForm) {
    startTransition(async () => {
      const result = await resetOfficeForm(form.id);
      if (result.ok) toast.success("Your office is back on the standard form");
      else toast.error(result.error);
    });
  }

  const newButton = (
    <Button asChild>
      <Link href="/forms/new">
        <Plus /> New form
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Forms"
        description={
          isAdmin
            ? "Forms are shared templates. An office gets its own version the first time the form is edited for it."
            : "The check-in forms assigned to your office. Your edits apply to your office only."
        }
      >
        {isAdmin ? newButton : null}
      </PageHeader>

      {forms.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No forms yet"
          description={
            isAdmin
              ? "Create a form with the questions visitors answer at check-in, then assign it to an office."
              : "No forms are assigned to your office yet. Ask an administrator to assign one."
          }
        >
          {isAdmin ? newButton : null}
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {forms.map((form) => (
            <Card key={form.id} className="flex flex-col">
              <CardHeader>
                <CardTitle className="truncate">
                  <Link href={`/forms/${form.id}`} className="hover:underline">
                    {form.name}
                  </Link>
                </CardTitle>
                <CardDescription className="line-clamp-2">
                  {form.description || `${form.fields.length} field${form.fields.length === 1 ? "" : "s"}`}
                </CardDescription>
                <CardAction>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Actions for ${form.name}`}>
                        <Ellipsis />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/forms/${form.id}`}>
                          <Pencil /> Edit
                        </Link>
                      </DropdownMenuItem>
                      {!isAdmin && form.customised ? (
                        <DropdownMenuItem disabled={pending} onSelect={() => handleReset(form)}>
                          <RotateCcw /> Reset to standard
                        </DropdownMenuItem>
                      ) : null}
                      {isAdmin ? (
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(form)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </CardAction>
              </CardHeader>
              <CardContent className="flex flex-1 flex-wrap content-start gap-1.5">
                <Badge variant={form.active ? "default" : "outline"}>{form.active ? "Active" : "Inactive"}</Badge>
                <Badge variant="secondary">
                  {form.fields.length} field{form.fields.length === 1 ? "" : "s"}
                </Badge>
                {isAdmin ? null : (
                  <Badge variant="outline">{form.customised ? "Your office’s version" : "Standard"}</Badge>
                )}
                {isAdmin
                  ? form.officeIds.map((id) =>
                      !officeName(id) ? null : hasOwnVersion(form.id, id) ? (
                        <Badge key={id} variant="outline" asChild>
                          <Link href={`/forms/${form.id}?office=${id}`} title={`Edit ${officeName(id)}’s own version`}>
                            {officeName(id)} · own version
                          </Link>
                        </Badge>
                      ) : (
                        <Badge key={id} variant="outline">
                          {officeName(id)}
                        </Badge>
                      ),
                    )
                  : null}
                {isAdmin && form.officeIds.length === 0 ? <Badge variant="outline">Not assigned</Badge> : null}
              </CardContent>
              {form.updatedAt ? (
                <CardFooter className="text-xs text-muted-foreground">
                  <span className="truncate">
                    Edited <LocalTime iso={form.updatedAt} />
                    {form.updatedByName ? ` by ${form.updatedByName}` : ""}
                  </span>
                </CardFooter>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "form"}?`}
        description="Receptionists will no longer be able to use it and any office versions are removed. Visits already recorded with this form are kept."
        confirmLabel="Delete form"
        pending={pending}
        onConfirm={handleDelete}
      />
    </>
  );
}

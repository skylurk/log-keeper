"use client";

import { useState, useTransition } from "react";
import { Building2, ClipboardList, Ellipsis, MapPin, Pencil, Plus, Trash2, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import { deleteOffice, saveOffice } from "@/app/actions/offices";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Office } from "@/lib/types";

type OfficeRow = Office & { formCount: number; receptionistCount: number };

export function OfficesView({ offices }: { offices: OfficeRow[] }) {
  const [editing, setEditing] = useState<OfficeRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<OfficeRow | null>(null);
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    if (!deleting) return;
    startTransition(async () => {
      const result = await deleteOffice(deleting.id);
      if (result.ok) {
        toast.success(`Deleted ${deleting.name}`);
        setDeleting(null);
      } else toast.error(result.error);
    });
  }

  return (
    <>
      <PageHeader title="Offices" description="Each office has its own forms, receptionists and visitor log.">
        <Button onClick={() => setEditing("new")}>
          <Plus /> New office
        </Button>
      </PageHeader>

      {offices.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No offices yet"
          description="Set up your first office, then assign forms and receptionists to it."
        >
          <Button onClick={() => setEditing("new")}>
            <Plus /> New office
          </Button>
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {offices.map((office) => (
            <Card key={office.id}>
              <CardHeader>
                <CardTitle className="truncate">{office.name}</CardTitle>
                <CardDescription className="flex items-center gap-1.5">
                  <MapPin className="size-3.5 shrink-0" />
                  <span className="truncate">{office.location || "No location set"}</span>
                </CardDescription>
                <CardAction>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Actions for ${office.name}`}>
                        <Ellipsis />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setEditing(office)}>
                        <Pencil /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(office)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </CardAction>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <ClipboardList className="size-4" /> {office.formCount} form{office.formCount === 1 ? "" : "s"}
                </span>
                <span className="flex items-center gap-1.5">
                  <UserRoundCheck className="size-4" /> {office.receptionistCount} receptionist
                  {office.receptionistCount === 1 ? "" : "s"}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <OfficeDialog
        key={editing === "new" ? "new" : (editing?.id ?? "closed")}
        office={editing}
        onClose={() => setEditing(null)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "office"}?`}
        description="Its forms are unassigned from it and stay available. Past visits remain in the visitor log."
        confirmLabel="Delete office"
        pending={pending}
        onConfirm={handleDelete}
      />
    </>
  );
}

function OfficeDialog({ office, onClose }: { office: OfficeRow | "new" | null; onClose: () => void }) {
  const existing = office && office !== "new" ? office : null;
  const [name, setName] = useState(existing?.name ?? "");
  const [location, setLocation] = useState(existing?.location ?? "");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      const result = await saveOffice(existing?.id ?? null, { name, location });
      if (result.ok) {
        toast.success(existing ? "Office updated" : "Office created");
        onClose();
      } else setError(result.error);
    });
  }

  return (
    <Dialog open={office !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{existing ? "Edit office" : "New office"}</DialogTitle>
            <DialogDescription>
              {existing ? "Change the office’s details." : "Add an office, then assign forms and receptionists to it."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="office-name">Name</Label>
            <Input
              id="office-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              placeholder="Main office"
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="office-location">Location</Label>
            <Input
              id="office-location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              maxLength={200}
              placeholder="Street, city (optional)"
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : existing ? "Save changes" : "Create office"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Ban, CircleCheck, Ellipsis, KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import {
  createPerson,
  deletePerson,
  resetPersonPassword,
  setPersonDisabled,
  updatePerson,
} from "@/app/actions/people";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState, PageHeader } from "@/components/page-header";
import { initials } from "@/components/user-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Office, Person, Role } from "@/lib/types";

type Receptionist = Person;

const COPY = {
  receptionist: {
    title: "Receptionists",
    description: "Front-desk staff sign in to check visitors in at their office.",
    one: "receptionist",
    One: "Receptionist",
    emptyTitle: "No receptionists yet",
    emptyText: "Create an account for each receptionist and assign them to the office they work at.",
    icon: UserRoundCheck,
  },
  admin: {
    title: "Administrators",
    description: "Administrators manage offices, forms, receptionists and other administrators.",
    one: "administrator",
    One: "Administrator",
    emptyTitle: "No administrators yet",
    emptyText: "Add another administrator to share the setup work.",
    icon: ShieldCheck,
  },
} as const;

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; person: Receptionist }
  | { kind: "password"; person: Receptionist }
  | { kind: "delete"; person: Receptionist }
  | null;

export function PeopleView({
  role,
  people: receptionists,
  offices,
  currentUid,
}: {
  role: Role;
  people: Person[];
  offices: Office[];
  currentUid: string;
}) {
  const copy = COPY[role];
  const needsOffice = role === "receptionist";
  const [dialog, setDialog] = useState<DialogState>(null);
  const [pending, startTransition] = useTransition();
  const close = () => setDialog(null);
  const officeName = (id: string | null) => offices.find((office) => office.id === id)?.name ?? "No office";

  function toggleDisabled(person: Receptionist) {
    startTransition(async () => {
      const result = await setPersonDisabled(person.uid, !person.disabled);
      if (result.ok) toast.success(person.disabled ? `${person.name} can sign in again` : `${person.name} can no longer sign in`);
      else toast.error(result.error);
    });
  }

  function handleDelete(person: Receptionist) {
    startTransition(async () => {
      const result = await deletePerson(person.uid);
      if (result.ok) {
        toast.success(`Deleted ${person.name}`);
        close();
      } else toast.error(result.error);
    });
  }

  const addButton = (
    <Button onClick={() => setDialog({ kind: "create" })} disabled={needsOffice && offices.length === 0}>
      <Plus /> New {copy.one}
    </Button>
  );

  return (
    <>
      <PageHeader title={copy.title} description={copy.description}>
        {addButton}
      </PageHeader>

      {needsOffice && offices.length === 0 ? (
        <EmptyState
          icon={UserRoundCheck}
          title="Set up an office first"
          description="Every receptionist is assigned to an office, so create one before adding staff."
        >
          <Button asChild>
            <Link href="/offices">Go to offices</Link>
          </Button>
        </EmptyState>
      ) : receptionists.length === 0 ? (
        <EmptyState
          icon={copy.icon}
          title={copy.emptyTitle}
          description={copy.emptyText}
        >
          {addButton}
        </EmptyState>
      ) : (
        <Card className="overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{copy.One}</TableHead>
                {needsOffice ? <TableHead className="hidden sm:table-cell">Office</TableHead> : null}
                <TableHead>Status</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {receptionists.map((person) => (
                <TableRow key={person.uid}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="hidden sm:flex">
                        <AvatarFallback className="text-xs">{initials(person.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {person.name}
                          {person.uid === currentUid ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{person.email}</p>
                        {needsOffice ? (
                          <p className="truncate text-xs text-muted-foreground sm:hidden">{officeName(person.officeId)}</p>
                        ) : null}
                      </div>
                    </div>
                  </TableCell>
                  {needsOffice ? <TableCell className="hidden sm:table-cell">{officeName(person.officeId)}</TableCell> : null}
                  <TableCell>
                    <Badge variant={person.disabled ? "outline" : "secondary"}>
                      {person.disabled ? "Disabled" : "Active"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {/* Your own name and password are managed on the Profile page. */}
                    {person.uid === currentUid ? null : (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`Actions for ${person.name}`}>
                          <Ellipsis />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", person })}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setDialog({ kind: "password", person })}>
                          <KeyRound /> Reset password
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={pending} onSelect={() => toggleDisabled(person)}>
                          {person.disabled ? <CircleCheck /> : <Ban />}
                          {person.disabled ? "Enable sign-in" : "Disable sign-in"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ kind: "delete", person })}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <ReceptionistDialog
          role={role}
          key={dialog.kind === "edit" ? dialog.person.uid : "create"}
          person={dialog.kind === "edit" ? dialog.person : null}
          offices={offices}
          onClose={close}
        />
      ) : null}
      {dialog?.kind === "password" ? <PasswordDialog person={dialog.person} onClose={close} /> : null}
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(open) => !open && close()}
        title={`Delete ${dialog?.kind === "delete" ? dialog.person.name : copy.one}?`}
        description="Their account is removed and they can no longer sign in. Everything they recorded stays in the logs."
        confirmLabel={`Delete ${copy.one}`}
        pending={pending}
        onConfirm={() => dialog?.kind === "delete" && handleDelete(dialog.person)}
      />
    </>
  );
}

function ErrorText({ children }: { children: string }) {
  return children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;
}

function ReceptionistDialog({
  role,
  person,
  offices,
  onClose,
}: {
  role: Role;
  person: Receptionist | null;
  offices: Office[];
  onClose: () => void;
}) {
  const [name, setName] = useState(person?.name ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [officeId, setOfficeId] = useState(person?.officeId ?? offices[0]?.id ?? "");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const copy = COPY[role];
  const needsOffice = role === "receptionist";

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      const office = needsOffice ? officeId : undefined;
      const result = person
        ? await updatePerson(person.uid, { name, officeId: office })
        : await createPerson({ role, name, email, password, officeId: office });
      if (result.ok) {
        toast.success(person ? `${copy.One} updated` : `${name} can now sign in`);
        onClose();
      } else setError(result.error);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{person ? `Edit ${copy.one}` : `New ${copy.one}`}</DialogTitle>
            <DialogDescription>
              {person
                ? needsOffice
                  ? "Change their name or move them to another office."
                  : "Change their name."
                : needsOffice
                  ? "They sign in with this email and password. Share the password with them securely."
                  : "They get full access to every office, form and account. Share the password with them securely."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="receptionist-name">Full name</Label>
            <Input
              id="receptionist-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              required
            />
          </div>
          {person ? null : (
            <>
              <div className="grid gap-2">
                <Label htmlFor="receptionist-email">Email</Label>
                <Input
                  id="receptionist-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="off"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="receptionist-password">Temporary password</Label>
                <Input
                  id="receptionist-password"
                  type="text"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  autoComplete="off"
                  placeholder="At least 8 characters"
                  required
                />
              </div>
            </>
          )}
          {needsOffice ? (
          <div className="grid gap-2">
            <Label htmlFor="receptionist-office">Office</Label>
            <Select value={officeId} onValueChange={setOfficeId}>
              <SelectTrigger id="receptionist-office" className="w-full">
                <SelectValue placeholder="Choose an office" />
              </SelectTrigger>
              <SelectContent>
                {offices.map((office) => (
                  <SelectItem key={office.id} value={office.id}>
                    {office.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          ) : null}
          <ErrorText>{error}</ErrorText>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || (needsOffice && !officeId)}>
              {pending ? "Saving…" : person ? "Save changes" : `Create ${copy.one}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PasswordDialog({ person, onClose }: { person: Receptionist; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      const result = await resetPersonPassword(person.uid, password);
      if (result.ok) {
        toast.success(`Password reset for ${person.name}`);
        onClose();
      } else setError(result.error);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Reset password</DialogTitle>
            <DialogDescription>
              Set a new password for {person.name}. They are signed out everywhere and must use the new one.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="text"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              autoComplete="off"
              placeholder="At least 8 characters"
              required
            />
          </div>
          <ErrorText>{error}</ErrorText>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Reset password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

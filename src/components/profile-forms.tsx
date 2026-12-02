"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { changePassword, updateProfile } from "@/app/actions/profile";
import { initials } from "@/components/user-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AppUser } from "@/lib/types";

export function ProfileForms({ user, officeName }: { user: AppUser; officeName: string | null }) {
  const [name, setName] = useState(user.name);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingName, startName] = useTransition();
  const [savingPassword, startPassword] = useTransition();

  function handleName(event: React.FormEvent) {
    event.preventDefault();
    startName(async () => {
      const result = await updateProfile({ name });
      if (result.ok) toast.success("Profile updated");
      else toast.error(result.error);
    });
  }

  function handlePassword(event: React.FormEvent) {
    event.preventDefault();
    setPasswordError("");
    if (next !== confirm) {
      setPasswordError("The new passwords do not match.");
      return;
    }
    startPassword(async () => {
      const result = await changePassword({ current, next });
      if (result.ok) {
        toast.success("Password changed");
        setCurrent("");
        setNext("");
        setConfirm("");
      } else setPasswordError(result.error);
    });
  }

  return (
    <div className="grid max-w-2xl gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>How you appear to others in Log Keeper.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-5 flex items-center gap-4">
            <Avatar className="size-14">
              <AvatarFallback className="bg-primary text-lg font-medium text-primary-foreground">
                {initials(name || user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate font-medium">{user.email}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="capitalize">
                  {user.role}
                </Badge>
                {user.role === "receptionist" ? <Badge variant="outline">{officeName ?? "No office assigned"}</Badge> : null}
              </div>
            </div>
          </div>
          <form onSubmit={handleName} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="profile-name">Display name</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                autoComplete="name"
                required
              />
            </div>
            <Button type="submit" disabled={savingName || name.trim() === user.name} className="justify-self-start">
              {savingName ? "Saving…" : "Save name"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Changing your password signs you out on your other devices.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePassword} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                type="password"
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="next-password">New password</Label>
                <Input
                  id="next-password"
                  type="password"
                  value={next}
                  onChange={(event) => setNext(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
            </div>
            {passwordError ? (
              <p role="alert" className="text-sm text-destructive">
                {passwordError}
              </p>
            ) : null}
            <Button type="submit" disabled={savingPassword} className="justify-self-start">
              {savingPassword ? "Changing…" : "Change password"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

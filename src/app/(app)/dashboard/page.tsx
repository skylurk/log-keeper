import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import Link from "next/link";
import { Building2, ClipboardList, DoorOpen, UserRoundCheck, UserRoundPlus, Users } from "lucide-react";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  countCollection,
  getOffice,
  listOfficeForms,
  listLogs,
  listOnSite,
  listReceptionists,
  listVisits,
} from "@/lib/data";
import { requireUser } from "@/lib/session";
import type { AppUser, LogEntry, Visit } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

// Data streams in behind this boundary so the page shell appears instantly on navigation.
export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  return user.role === "admin" ? <AdminDashboard user={user} /> : <ReceptionistDashboard user={user} />;
}

function Stat({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl font-semibold tabular-nums">{value}</CardTitle>
        <CardAction>
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{hint}</CardContent>
    </Card>
  );
}

function OnSiteList({ visits, showOffice }: { visits: Visit[]; showOffice: boolean }) {
  if (!visits.length) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Nobody is checked in right now.</p>;
  }
  return (
    <ul className="divide-y">
      {visits.slice(0, 8).map((visit) => (
        <li key={visit.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <div className="min-w-0">
            <p className="truncate font-medium">{visit.visitorName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {showOffice ? `${visit.officeName} · ` : ""}
              {visit.formName}
            </p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">
            <LocalTime iso={visit.arrivedAt} format="time" />
          </span>
        </li>
      ))}
    </ul>
  );
}

function ActivityList({ entries }: { entries: LogEntry[] }) {
  if (!entries.length) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No activity recorded yet.</p>;
  }
  return (
    <ul className="divide-y">
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
          <div className="min-w-0">
            <p className="truncate">{entry.summary}</p>
            <p className="truncate text-xs text-muted-foreground">{entry.actorName}</p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">
            <LocalTime iso={entry.at} />
          </span>
        </li>
      ))}
    </ul>
  );
}

async function AdminDashboard({ user }: { user: AppUser }) {
  const [offices, forms, receptionists, onSite, recent, logs] = await Promise.all([
    countCollection("offices"),
    countCollection("forms"),
    listReceptionists(),
    listOnSite(),
    listVisits({ days: 1 }),
    listLogs({ limit: 8 }),
  ]);
  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(" ")[0]}`} description="What is happening across your offices.">
        <Button asChild>
          <Link href="/check-in">
            <UserRoundPlus /> Check in a visitor
          </Link>
        </Button>
      </PageHeader>
      {offices === 0 ? (
        <Card className="mb-6 border-primary/30 bg-primary/5">
          <CardHeader>
            <CardTitle>Start by setting up an office</CardTitle>
            <CardDescription>
              Create an office, build a check-in form for it, then add a receptionist to run its front desk.
            </CardDescription>
            <CardAction>
              <Button asChild>
                <Link href="/offices">Set up an office</Link>
              </Button>
            </CardAction>
          </CardHeader>
        </Card>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="On site now" value={onSite.length} hint="Checked in and not yet checked out" icon={DoorOpen} />
        <Stat label="Visitors, last 24 hours" value={recent.length} hint="Check-ins across all offices" icon={Users} />
        <Stat label="Offices" value={offices} hint={`${forms} form${forms === 1 ? "" : "s"} in total`} icon={Building2} />
        <Stat
          label="Receptionists"
          value={receptionists.length}
          hint={`${receptionists.filter((person) => !person.disabled).length} active`}
          icon={UserRoundCheck}
        />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>On site now</CardTitle>
            <CardDescription>Visitors currently in your offices.</CardDescription>
            <CardAction>
              <Button variant="outline" size="sm" asChild>
                <Link href="/visitors">All visitors</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <OnSiteList visits={onSite} showOffice />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>The latest changes and sign-ins.</CardDescription>
            <CardAction>
              <Button variant="outline" size="sm" asChild>
                <Link href="/logs">Activity log</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ActivityList entries={logs.entries} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

async function ReceptionistDashboard({ user }: { user: AppUser }) {
  if (!user.officeId) {
    return (
      <>
        <PageHeader title={`Welcome, ${user.name.split(" ")[0]}`} />
        <Card>
          <CardHeader>
            <CardTitle>No office assigned</CardTitle>
            <CardDescription>
              Your account is not assigned to an office yet. Ask an administrator to assign you so you can check
              visitors in.
            </CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }
  const [office, forms, onSite, recent] = await Promise.all([
    getOffice(user.officeId),
    listOfficeForms(user.officeId),
    listOnSite(user.officeId),
    listVisits({ days: 1, officeId: user.officeId }),
  ]);
  const activeForms = forms.filter((form) => form.active);
  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(" ")[0]}`} description={`Front desk at ${office?.name ?? "your office"}.`}>
        <Button asChild>
          <Link href="/check-in">
            <UserRoundPlus /> Check in a visitor
          </Link>
        </Button>
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="On site now" value={onSite.length} hint="Checked in and not yet checked out" icon={DoorOpen} />
        <Stat label="Visitors, last 24 hours" value={recent.length} hint="Check-ins at this office" icon={Users} />
        <Stat label="Check-in forms" value={activeForms.length} hint="Active forms for this office" icon={ClipboardList} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>On site now</CardTitle>
            <CardDescription>Check visitors out from the Visitors page when they leave.</CardDescription>
            <CardAction>
              <Button variant="outline" size="sm" asChild>
                <Link href="/visitors">Visitors</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <OnSiteList visits={onSite} showOffice={false} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your forms</CardTitle>
            <CardDescription>Forms assigned to this office. You can edit their fields.</CardDescription>
          </CardHeader>
          <CardContent>
            {forms.length ? (
              <ul className="divide-y">
                {forms.map((form) => (
                  <li key={form.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <Link href={`/forms/${form.id}`} className="min-w-0 truncate font-medium hover:underline">
                      {form.name}
                    </Link>
                    <Badge variant={form.active ? "secondary" : "outline"}>{form.active ? "Active" : "Inactive"}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No forms are assigned to this office yet. Ask an administrator to assign one.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

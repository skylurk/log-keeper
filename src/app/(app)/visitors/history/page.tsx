import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, UserRound } from "lucide-react";
import Loading from "../../loading";
import { LocalTime } from "@/components/local-time";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listVisitorHistory } from "@/lib/data";
import { formatDuration, topCounts } from "@/lib/stats";
import { requireUser } from "@/lib/session";
import { visitorKey } from "@/lib/visit-roles";

export const metadata: Metadata = { title: "Visit history" };

type Props = { searchParams: Promise<{ who?: string | string[] }> };

export default function VisitorHistoryPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const key = visitorKey(typeof query.who === "string" ? query.who : "");
  const isAdmin = user.role === "admin";
  // Receptionists see only the visits made to their own office.
  const visits = key ? await listVisitorHistory(key, isAdmin ? undefined : (user.officeId ?? "none")) : [];
  const back = (
    <Button variant="outline" asChild>
      <Link href="/visitors">
        <ArrowLeft /> Visitors
      </Link>
    </Button>
  );

  if (!visits.length) {
    return (
      <>
        <PageHeader title="Visit history">{back}</PageHeader>
        <EmptyState
          icon={UserRound}
          title="No visits found"
          description="There are no visits recorded under that name. Pick a visitor from the Visitors page."
        />
      </>
    );
  }

  const latest = visits[0];
  const first = visits[visits.length - 1];
  const durations = visits
    .filter((visit) => visit.departedAt)
    .map((visit) => Date.parse(visit.departedAt!) - Date.parse(visit.arrivedAt));
  const average = durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null;
  const reasons = topCounts(visits.map((visit) => visit.reason), 4);
  const offices = topCounts(visits.map((visit) => visit.officeName), 4);
  const companies = topCounts(visits.map((visit) => visit.company), 1);
  const onSite = visits.some((visit) => !visit.departedAt);

  const facts = [
    { label: "Visits", value: String(visits.length) },
    { label: "Usual reason", value: reasons[0]?.label ?? "Not recorded" },
    { label: "Average stay", value: average === null ? "Not recorded" : formatDuration(average) },
    { label: "Company", value: companies[0]?.label ?? "Not recorded" },
  ];

  return (
    <>
      <PageHeader
        title={latest.visitorName}
        description={`Every visit recorded under this name${isAdmin ? "" : " at your office"}.`}
      >
        {onSite ? <Badge>On site now</Badge> : null}
        {back}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {facts.map((fact) => (
          <Card key={fact.label}>
            <CardHeader>
              <CardDescription>{fact.label}</CardDescription>
              <CardTitle className="truncate text-2xl font-semibold" title={fact.value}>
                {fact.value}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Reason for visit</TableHead>
                <TableHead className="hidden md:table-cell">Visiting</TableHead>
                {isAdmin ? <TableHead className="hidden sm:table-cell">Office</TableHead> : null}
                <TableHead className="hidden lg:table-cell">Stay</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visits.map((visit) => (
                <TableRow key={visit.id} className="align-top">
                  <TableCell className="whitespace-nowrap">
                    <LocalTime iso={visit.arrivedAt} />
                    {isAdmin ? <p className="text-xs text-muted-foreground sm:hidden">{visit.officeName}</p> : null}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <p className="font-medium">{visit.reason || "Not recorded"}</p>
                    <p className="text-xs text-muted-foreground">{visit.formName}</p>
                  </TableCell>
                  <TableCell className="hidden whitespace-normal text-muted-foreground md:table-cell">
                    {visit.host || "—"}
                  </TableCell>
                  {isAdmin ? <TableCell className="hidden sm:table-cell">{visit.officeName}</TableCell> : null}
                  <TableCell className="hidden lg:table-cell">
                    {visit.departedAt ? (
                      formatDuration(Date.parse(visit.departedAt) - Date.parse(visit.arrivedAt))
                    ) : (
                      <Badge>On site</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Reasons for visiting</CardTitle>
            </CardHeader>
            <CardContent>
              <CountList items={reasons} total={visits.length} empty="No reasons recorded." />
            </CardContent>
          </Card>
          {isAdmin ? (
            <Card>
              <CardHeader>
                <CardTitle>Offices visited</CardTitle>
              </CardHeader>
              <CardContent>
                <CountList items={offices} total={visits.length} empty="No offices recorded." />
              </CardContent>
            </Card>
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">First visit</p>
                <LocalTime iso={first.arrivedAt} />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Most recent visit</p>
                <LocalTime iso={latest.arrivedAt} />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Visitors are matched by name, so two people with the same name appear together.
      </p>
    </>
  );
}

function CountList({
  items,
  total,
  empty,
}: {
  items: { label: string; count: number }[];
  total: number;
  empty: string;
}) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="grid gap-2.5 text-sm">
      {items.map((item) => (
        <li key={item.label}>
          <div className="flex justify-between gap-3">
            <span className="truncate">{item.label}</span>
            <span className="shrink-0 text-muted-foreground tabular-nums">{item.count}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted">
            <div className="h-full rounded-full bg-[var(--viz-1)]" style={{ width: `${(item.count / total) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

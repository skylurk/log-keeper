"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { History, LogOut, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { checkOut } from "@/app/actions/visits";
import { LocalTime } from "@/components/local-time";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Office, Visit } from "@/lib/types";

const RANGE_LABELS: Record<string, string> = {
  "1": "Last 24 hours",
  "7": "Last 7 days",
  "30": "Last 30 days",
  "90": "Last 90 days",
};

export function VisitorsView({
  visits,
  offices,
  officeId,
  days,
  isAdmin,
  truncated,
}: {
  visits: Visit[];
  offices: Office[];
  officeId: string;
  days: number;
  isAdmin: boolean;
  truncated: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [viewing, setViewing] = useState<Visit | null>(null);
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return visits.filter((visit) => {
      if (status === "in" && visit.departedAt) return false;
      if (status === "out" && !visit.departedAt) return false;
      if (!term) return true;
      return (
        visit.visitorName.toLowerCase().includes(term) ||
        visit.answers.some((answer) => answer.value.toLowerCase().includes(term))
      );
    });
  }, [visits, search, status]);

  function navigate(next: { days?: number; office?: string }) {
    const params = new URLSearchParams();
    params.set("days", String(next.days ?? days));
    const office = next.office ?? officeId;
    if (isAdmin && office !== "all") params.set("office", office);
    router.push(`/visitors?${params}`);
  }

  function handleCheckOut(visit: Visit) {
    setCheckingOut(visit.id);
    startTransition(async () => {
      const result = await checkOut(visit.id);
      if (result.ok) {
        toast.success(`${visit.visitorName} checked out`);
        setViewing(null);
      } else toast.error(result.error);
      setCheckingOut(null);
    });
  }

  return (
    <>
      <PageHeader
        title="Visitors"
        description={isAdmin ? "Everyone who has checked in across your offices." : "Everyone who has checked in at your office."}
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:flex lg:items-center">
        <div className="relative sm:col-span-2 lg:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search visitors and answers"
            aria-label="Search visitors"
            className="pl-8"
          />
        </div>
        {isAdmin && offices.length > 0 ? (
          <Select value={officeId} onValueChange={(office) => navigate({ office })}>
            <SelectTrigger aria-label="Office" className="w-full lg:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All offices</SelectItem>
              {offices.map((office) => (
                <SelectItem key={office.id} value={office.id}>
                  {office.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Select value={String(days)} onValueChange={(value) => navigate({ days: Number(value) })}>
          <SelectTrigger aria-label="Period" className="w-full lg:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(RANGE_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger aria-label="Status" className="w-full lg:w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any status</SelectItem>
            <SelectItem value="in">On site</SelectItem>
            <SelectItem value="out">Checked out</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={visits.length ? "No matching visitors" : "No visitors in this period"}
          description={
            visits.length
              ? "Try a different search or status."
              : "Visitors appear here as soon as they are checked in at the desk."
          }
        />
      ) : (
        <Card className="overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Visitor</TableHead>
                <TableHead className="hidden lg:table-cell">Reason for visit</TableHead>
                <TableHead className="hidden md:table-cell">{isAdmin ? "Office · form" : "Form"}</TableHead>
                <TableHead className="hidden sm:table-cell">Arrived</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-0">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((visit) => (
                <TableRow key={visit.id}>
                  <TableCell className="max-w-44 sm:max-w-64">
                    <button
                      type="button"
                      onClick={() => setViewing(visit)}
                      className="block max-w-full truncate rounded-sm text-left font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {visit.visitorName}
                    </button>
                    <p className="truncate text-xs text-muted-foreground sm:hidden">
                      <LocalTime iso={visit.arrivedAt} />
                    </p>
                  </TableCell>
                  <TableCell className="hidden max-w-48 truncate lg:table-cell">{visit.reason || "—"}</TableCell>
                  <TableCell className="hidden max-w-56 truncate text-muted-foreground md:table-cell">
                    {isAdmin ? `${visit.officeName} · ` : ""}
                    {visit.formName}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <LocalTime iso={visit.arrivedAt} />
                  </TableCell>
                  <TableCell>
                    {visit.departedAt ? (
                      <Badge variant="outline">Checked out</Badge>
                    ) : (
                      <Badge>On site</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {visit.departedAt ? null : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() => handleCheckOut(visit)}
                        aria-label={`Check out ${visit.visitorName}`}
                      >
                        <LogOut />
                        <span className="hidden sm:inline">{checkingOut === visit.id ? "…" : "Check out"}</span>
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {filtered.length} visitor{filtered.length === 1 ? "" : "s"}
        {truncated ? " · showing the most recent only; choose a shorter period to narrow the list" : ""}
      </p>

      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent>
          {viewing ? (
            <>
              <DialogHeader>
                <DialogTitle>{viewing.visitorName}</DialogTitle>
                <DialogDescription>
                  {viewing.officeName} · {viewing.formName}
                </DialogDescription>
              </DialogHeader>
              <dl className="grid max-h-[45svh] gap-3 overflow-y-auto text-sm">
                {viewing.answers.map((answer, index) => (
                  <div key={index}>
                    <dt className="text-xs text-muted-foreground">{answer.label}</dt>
                    <dd className="break-words whitespace-pre-wrap">{answer.value || "—"}</dd>
                  </div>
                ))}
              </dl>
              <dl className="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Checked in</dt>
                  <dd>
                    <LocalTime iso={viewing.arrivedAt} />
                  </dd>
                  {viewing.checkedInByName ? (
                    <dd className="text-xs text-muted-foreground">by {viewing.checkedInByName}</dd>
                  ) : null}
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Checked out</dt>
                  <dd>{viewing.departedAt ? <LocalTime iso={viewing.departedAt} /> : "Still on site"}</dd>
                  {viewing.checkedOutByName ? (
                    <dd className="text-xs text-muted-foreground">by {viewing.checkedOutByName}</dd>
                  ) : null}
                </div>
              </dl>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" asChild>
                  <Link href={`/visitors/history?who=${encodeURIComponent(viewing.visitorKey)}`}>
                    <History /> Visit history
                  </Link>
                </Button>
                {viewing.departedAt ? null : (
                  <Button disabled={pending} onClick={() => handleCheckOut(viewing)}>
                    <LogOut /> Check out
                  </Button>
                )}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

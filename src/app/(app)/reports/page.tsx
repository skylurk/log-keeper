import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import { ReportsView, type ReportVisit } from "@/components/reports/reports-view";
import { currentTime, listOffices, listVisits } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Reports" };

const RANGES = [7, 30, 90];
const VISIT_LIMIT = 5000;

type Props = { searchParams: Promise<{ days?: string | string[]; office?: string | string[] }> };

export default function ReportsPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const isAdmin = user.role === "admin";
  const days = RANGES.includes(Number(query.days)) ? Number(query.days) : 30;
  const offices = isAdmin ? await listOffices() : [];
  const requested = typeof query.office === "string" ? query.office : undefined;
  // Receptionists only ever see their own office's numbers.
  const officeId = isAdmin ? offices.find((office) => office.id === requested)?.id : (user.officeId ?? "none");
  // Twice the period, so each figure can be compared with the period before it.
  const visits = await listVisits({ days: days * 2, officeId, limit: VISIT_LIMIT });
  const now = await currentTime();
  const rows: ReportVisit[] = visits.map((visit) => ({
    arrived: Date.parse(visit.arrivedAt),
    departed: visit.departedAt ? Date.parse(visit.departedAt) : null,
    office: visit.officeName,
    form: visit.formName,
    name: visit.visitorName,
    key: visit.visitorKey,
    reason: visit.reason,
    company: visit.company,
    host: visit.host,
    by: visit.checkedInByName ?? "",
  }));
  return (
    <ReportsView
      visits={rows}
      now={now}
      days={days}
      offices={offices}
      officeId={isAdmin ? (officeId ?? "all") : "all"}
      isAdmin={isAdmin}
      truncated={visits.length >= VISIT_LIMIT}
    />
  );
}

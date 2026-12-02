import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import { VisitorsView } from "@/components/visits/visitors-view";
import { listOffices, listVisits, VISIT_PAGE_LIMIT } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Visitors" };

const RANGES = [1, 7, 30, 90];

type Props = { searchParams: Promise<{ days?: string | string[]; office?: string | string[] }> };

export default function VisitorsPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const isAdmin = user.role === "admin";
  const days = RANGES.includes(Number(query.days)) ? Number(query.days) : 7;
  const offices = isAdmin ? await listOffices() : [];
  const requested = typeof query.office === "string" ? query.office : undefined;
  // Receptionists only ever see their own office's visitors.
  const officeId = isAdmin ? offices.find((office) => office.id === requested)?.id : (user.officeId ?? "none");
  const visits = await listVisits({ days, officeId });
  return (
    <VisitorsView
      visits={visits}
      offices={offices}
      officeId={isAdmin ? (officeId ?? "all") : "all"}
      days={days}
      isAdmin={isAdmin}
      truncated={visits.length >= VISIT_PAGE_LIMIT}
    />
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";
import { ChartColumn, TrendingDown, TrendingUp } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ChartCard, RankedBars } from "@/components/reports/chart-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDuration, topCounts, type Count } from "@/lib/stats";
import type { Office } from "@/lib/types";

export type ReportVisit = {
  arrived: number;
  departed: number | null;
  office: string;
  form: string;
  name: string;
  key: string;
  reason: string;
  company: string;
  host: string;
  by: string;
};

const DAY = 24 * 60 * 60 * 1000;
const RANGE_LABELS: Record<string, string> = { "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days" };
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STAY_BUCKETS: [string, number][] = [
  ["Under 15 min", 15],
  ["15–30 min", 30],
  ["30–60 min", 60],
  ["1–2 h", 120],
  ["2–4 h", 240],
  ["Over 4 h", Infinity],
];
const RAMP = ["var(--viz-ramp-1)", "var(--viz-ramp-2)", "var(--viz-ramp-3)", "var(--viz-ramp-4)", "var(--viz-ramp-5)"];

const single = (label: string): ChartConfig => ({ visits: { label, color: "var(--viz-1)" } });
const SPLIT: ChartConfig = {
  returning: { label: "Returning", color: "var(--viz-1)" },
  fresh: { label: "New", color: "var(--viz-2)" },
};

const subscribe = () => () => {};
/** Dates are grouped in the viewer's time zone, so the charts are drawn in the browser only. */
const useMounted = () => useSyncExternalStore(subscribe, () => true, () => false);

const dayKey = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
/** Keeps the biggest few and folds the rest into "Other" so the list stays readable. */
function foldTail(counts: Count[], keep: number): Count[] {
  if (counts.length <= keep + 1) return counts;
  const rest = counts.slice(keep).reduce((sum, item) => sum + item.count, 0);
  return [...counts.slice(0, keep), { label: "Other", count: rest }];
}
const asTable = (first: string, counts: Count[], second = "Visits") => ({
  columns: [first, second],
  rows: counts.map((item) => [item.label, item.count]),
});

function analyse(all: ReportVisit[], now: number, days: number) {
  const start = now - days * DAY;
  const current = all.filter((visit) => visit.arrived >= start);
  const previous = all.filter((visit) => visit.arrived < start);

  // A visitor is "new" on their first visit in the data loaded (this period and the one before).
  const firstSeen = new Map<string, number>();
  for (const visit of all) firstSeen.set(visit.key, Math.min(firstSeen.get(visit.key) ?? Infinity, visit.arrived));

  const dayFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
  const daily = Array.from({ length: days }, (_, index) => {
    const time = now - (days - 1 - index) * DAY;
    return { key: dayKey(time), label: dayFormat.format(time), visits: 0, fresh: 0, returning: 0 };
  });
  const byDay = new Map(daily.map((day) => [day.key, day]));
  const hours = Array.from({ length: 24 }, (_, hour) => ({ label: hourLabel(hour), visits: 0 }));
  const weekdays = WEEKDAYS.map((label) => ({ label, visits: 0 }));
  const grid = WEEKDAYS.map(() => Array<number>(24).fill(0));
  const stays = STAY_BUCKETS.map(([label]) => ({ label, visits: 0 }));
  const stayTimes: number[] = [];

  for (const visit of current) {
    const date = new Date(visit.arrived);
    const weekday = (date.getDay() + 6) % 7;
    const day = byDay.get(dayKey(visit.arrived));
    if (day) {
      day.visits++;
      if (firstSeen.get(visit.key) === visit.arrived) day.fresh++;
      else day.returning++;
    }
    hours[date.getHours()].visits++;
    weekdays[weekday].visits++;
    grid[weekday][date.getHours()]++;
    if (visit.departed) {
      const minutes = (visit.departed - visit.arrived) / 60_000;
      stayTimes.push(visit.departed - visit.arrived);
      stays[STAY_BUCKETS.findIndex(([, limit]) => minutes < limit)].visits++;
    }
  }

  const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
  const previousStays = previous.filter((visit) => visit.departed).map((visit) => visit.departed! - visit.arrived);
  const people = new Map<string, { label: string; count: number; last: number; key: string }>();
  for (const visit of current) {
    const person = people.get(visit.key) ?? { label: visit.name, count: 0, last: 0, key: visit.key };
    person.count++;
    person.last = Math.max(person.last, visit.arrived);
    people.set(visit.key, person);
  }
  const visitors = [...people.values()].sort((a, b) => b.count - a.count || b.last - a.last);
  const busiest = [...daily].sort((a, b) => b.visits - a.visits)[0];
  const active = hours.map((hour, index) => (hour.visits ? index : -1)).filter((index) => index >= 0);
  const peakHour = [...hours].sort((a, b) => b.visits - a.visits)[0];

  return {
    current,
    previousCount: previous.length,
    unique: people.size,
    previousUnique: new Set(previous.map((visit) => visit.key)).size,
    repeat: visitors.filter((person) => person.count > 1).length,
    onSite: current.filter((visit) => !visit.departed).length,
    stay: average(stayTimes),
    previousStay: average(previousStays),
    daily,
    hours,
    // Show the hours between the first and last hour anyone arrived, with a little margin.
    hourRange: active.length ? [Math.max(0, active[0] - 1), Math.min(23, active[active.length - 1] + 1)] : [8, 17],
    weekdays,
    grid,
    gridMax: Math.max(1, ...grid.flat()),
    stays,
    busiest,
    peakHour,
    visitors,
    reasons: topCounts(current.map((visit) => visit.reason)),
    offices: topCounts(current.map((visit) => visit.office)),
    forms: topCounts(current.map((visit) => visit.form)),
    companies: topCounts(current.map((visit) => visit.company)),
    hosts: topCounts(current.map((visit) => visit.host)),
    staff: topCounts(current.map((visit) => visit.by)),
  };
}

export function ReportsView({
  visits,
  now,
  days,
  offices,
  officeId,
  isAdmin,
  truncated,
}: {
  visits: ReportVisit[];
  now: number;
  days: number;
  offices: Office[];
  officeId: string;
  isAdmin: boolean;
  truncated: boolean;
}) {
  const router = useRouter();
  const mounted = useMounted();
  const data = useMemo(() => analyse(visits, now, days), [visits, now, days]);
  const total = data.current.length;
  const period = RANGE_LABELS[String(days)].toLowerCase();

  function navigate(next: { days?: number; office?: string }) {
    const params = new URLSearchParams({ days: String(next.days ?? days) });
    const office = next.office ?? officeId;
    if (isAdmin && office !== "all") params.set("office", office);
    router.push(`/reports?${params}`);
  }

  const hourSlice = data.hours.slice(data.hourRange[0], data.hourRange[1] + 1);
  const columnAxis = (
    <>
      <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
      <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} />
    </>
  );

  return (
    <>
      <PageHeader
        title="Reports"
        description={isAdmin ? "How your offices are being visited." : "How your office is being visited."}
      />

      {/* One filter row scopes every figure and chart below it. */}
      <div className="mb-6 flex flex-col gap-2 sm:flex-row">
        <Select value={String(days)} onValueChange={(value) => navigate({ days: Number(value) })}>
          <SelectTrigger aria-label="Period" className="w-full sm:w-44">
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
        {isAdmin && offices.length > 0 ? (
          <Select value={officeId} onValueChange={(office) => navigate({ office })}>
            <SelectTrigger aria-label="Office" className="w-full sm:w-52">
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
      </div>

      {!mounted ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-28 rounded-xl" />
          ))}
          <Skeleton className="h-80 rounded-xl sm:col-span-2 xl:col-span-4" />
        </div>
      ) : total === 0 ? (
        <EmptyState
          icon={ChartColumn}
          title="No visits in this period"
          description="Charts appear once visitors have been checked in. Try a longer period."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Visits" value={total.toLocaleString()} now={total} before={data.previousCount} days={days} />
            <StatTile
              label="Different visitors"
              value={data.unique.toLocaleString()}
              now={data.unique}
              before={data.previousUnique}
              days={days}
            />
            <StatTile label="Average per day" value={(total / days).toFixed(1)} note={`Busiest: ${data.busiest.label} (${data.busiest.visits})`} />
            <StatTile
              label="Average stay"
              value={data.stay === null ? "—" : formatDuration(data.stay)}
              note={
                data.previousStay === null
                  ? "From visits that were checked out"
                  : `Previous ${days} days: ${formatDuration(data.previousStay)}`
              }
            />
            <StatTile
              label="Returning visitors"
              value={`${percent(data.repeat, data.unique)}%`}
              note={`${data.repeat} of ${data.unique} came more than once`}
            />
            <StatTile
              label="Checked out"
              value={`${percent(total - data.onSite, total)}%`}
              note={data.onSite ? `${data.onSite} not checked out yet` : "Everyone was checked out"}
            />
            <StatTile label="Busiest hour" value={data.peakHour.label} note={`${data.peakHour.visits} arrivals in the ${period}`} />
            <StatTile
              label="Top reason"
              value={data.reasons[0]?.label ?? "—"}
              note={data.reasons[0] ? `${percent(data.reasons[0].count, total)}% of visits` : "No reasons recorded"}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <ChartCard
              className="lg:col-span-2"
              title="Visits per day"
              description={`Check-ins each day over the ${period}.`}
              table={{ columns: ["Day", "Visits"], rows: data.daily.map((day) => [day.label, day.visits]) }}
            >
              <ChartContainer config={single("Visits")} className="aspect-auto h-64 w-full">
                <AreaChart data={data.daily} margin={{ left: 0, right: 8, top: 8 }}>
                  {columnAxis}
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} />
                  <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                  <Area
                    dataKey="visits"
                    type="linear"
                    stroke="var(--color-visits)"
                    strokeWidth={2}
                    fill="var(--color-visits)"
                    fillOpacity={0.1}
                    activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ChartContainer>
            </ChartCard>

            <ChartCard
              title="Reasons for visit"
              description="Why people came, most common first."
              empty={!data.reasons.length && "No reasons recorded. Mark a form field as the reason for visit."}
              table={asTable("Reason", data.reasons)}
            >
              <RankedBars items={foldTail(data.reasons, 7)} total={total} />
            </ChartCard>

            <ChartCard
              title="New and returning visitors"
              description={`New means a first visit within the last ${days * 2} days.`}
              table={{
                columns: ["Day", "New", "Returning"],
                rows: data.daily.map((day) => [day.label, day.fresh, day.returning]),
              }}
            >
              <ChartContainer config={SPLIT} className="aspect-auto h-64 w-full">
                <BarChart data={data.daily} margin={{ left: 0, right: 8, top: 8 }}>
                  {columnAxis}
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="returning" stackId="a" fill="var(--color-returning)" maxBarSize={24} stroke="var(--card)" strokeWidth={1} />
                  <Bar dataKey="fresh" stackId="a" fill="var(--color-fresh)" maxBarSize={24} radius={[4, 4, 0, 0]} stroke="var(--card)" strokeWidth={1} />
                </BarChart>
              </ChartContainer>
            </ChartCard>

            <ChartCard
              title="Arrivals by hour"
              description="When visitors check in during the day."
              table={{ columns: ["Hour", "Visits"], rows: hourSlice.map((hour) => [hour.label, hour.visits]) }}
            >
              <Columns data={hourSlice} />
            </ChartCard>

            <ChartCard
              title="Arrivals by day of the week"
              description="Which days are busiest."
              table={{ columns: ["Day", "Visits"], rows: data.weekdays.map((day) => [day.label, day.visits]) }}
            >
              <Columns data={data.weekdays} />
            </ChartCard>

            <ChartCard
              className="lg:col-span-2"
              title="Busy times"
              description="Arrivals by day of the week and hour. Darker means busier."
              table={{
                columns: ["Day and hour", "Visits"],
                rows: data.grid.flatMap((row, day) =>
                  row.flatMap((count, hour) => (count ? [[`${WEEKDAYS[day]} ${hourLabel(hour)}`, count]] : [])),
                ),
              }}
            >
              <Heatmap grid={data.grid} max={data.gridMax} from={data.hourRange[0]} to={data.hourRange[1]} />
            </ChartCard>

            <ChartCard
              title="Length of stay"
              description="How long visitors stayed, from check-in to check-out."
              empty={data.stay === null && "No visits have been checked out in this period."}
              table={{ columns: ["Stay", "Visits"], rows: data.stays.map((stay) => [stay.label, stay.visits]) }}
            >
              <Columns data={data.stays} />
            </ChartCard>

            <ChartCard
              title="Forms used"
              description="Which check-in forms were filled in."
              table={asTable("Form", data.forms)}
            >
              <RankedBars items={foldTail(data.forms, 7)} total={total} />
            </ChartCard>

            {isAdmin && officeId === "all" ? (
              <ChartCard title="Visits by office" description="Where visitors checked in." table={asTable("Office", data.offices)}>
                <RankedBars items={data.offices.slice(0, 10)} total={total} />
              </ChartCard>
            ) : null}

            <ChartCard
              title="Most frequent visitors"
              description="Pick a name to see that visitor’s history."
              table={{
                columns: ["Visitor", "Visits"],
                rows: data.visitors.slice(0, 50).map((person) => [person.label, person.count]),
              }}
            >
              <RankedBars
                items={data.visitors.slice(0, 8).map((person) => ({
                  label: person.label,
                  count: person.count,
                  href: `/visitors/history?who=${encodeURIComponent(person.key)}`,
                }))}
              />
            </ChartCard>

            <ChartCard
              title="Companies"
              description="Where visitors came from."
              empty={!data.companies.length && "No companies recorded."}
              table={asTable("Company", data.companies)}
            >
              <RankedBars items={data.companies.slice(0, 8)} total={total} />
            </ChartCard>

            <ChartCard
              title="Who is being visited"
              description="The people and teams visitors came to see."
              empty={!data.hosts.length && "No hosts recorded."}
              table={asTable("Visiting", data.hosts)}
            >
              <RankedBars items={data.hosts.slice(0, 8)} total={total} />
            </ChartCard>

            {isAdmin ? (
              <ChartCard
                title="Check-ins by receptionist"
                description="Who recorded the visits."
                table={asTable("Recorded by", data.staff, "Check-ins")}
              >
                <RankedBars items={data.staff.slice(0, 8)} total={total} unit="check-ins" />
              </ChartCard>
            ) : null}
          </div>
          {truncated ? (
            <p className="mt-4 text-xs text-muted-foreground">
              There are more visits than this page can load at once, so older ones are left out. Choose a shorter
              period or a single office for complete figures.
            </p>
          ) : null}
        </>
      )}
    </>
  );
}

function StatTile({
  label,
  value,
  note,
  now,
  before,
  days,
}: {
  label: string;
  value: string;
  note?: string;
  now?: number;
  before?: number;
  days?: number;
}) {
  const change = now !== undefined && before ? Math.round(((now - before) / before) * 100) : null;
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="truncate text-3xl font-semibold" title={value}>
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">
        {note ??
          (change === null ? (
            `No visits in the previous ${days} days`
          ) : (
            <span className="flex items-center gap-1">
              <span
                className="flex items-center gap-1 font-medium"
                style={{ color: change >= 0 ? "var(--viz-up)" : "var(--viz-down)" }}
              >
                {change >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                {change >= 0 ? "+" : ""}
                {change}%
              </span>
              vs previous {days} days
            </span>
          ))}
      </CardContent>
    </Card>
  );
}

/** Thin single-colour columns for ordered categories (hours, weekdays, length-of-stay bands). */
function Columns({ data }: { data: { label: string; visits: number }[] }) {
  return (
    <ChartContainer config={single("Visits")} className="aspect-auto h-56 w-full">
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
        <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} />
        <ChartTooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<ChartTooltipContent />} />
        <Bar dataKey="visits" fill="var(--color-visits)" radius={[4, 4, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ChartContainer>
  );
}

function Heatmap({ grid, max, from, to }: { grid: number[][]; max: number; from: number; to: number }) {
  const hours = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  const shade = (count: number) => RAMP[Math.min(RAMP.length - 1, Math.ceil((count / max) * RAMP.length) - 1)];
  return (
    <div>
      <div className="overflow-x-auto">
        <div
          className="grid min-w-[30rem] gap-0.5 text-xs text-muted-foreground"
          style={{ gridTemplateColumns: `2.5rem repeat(${hours.length}, minmax(0, 1fr))` }}
        >
          <span />
          {hours.map((hour) => (
            <span key={hour} className="pb-1 text-center tabular-nums">
              {hour % 2 === 0 || hours.length <= 12 ? String(hour).padStart(2, "0") : ""}
            </span>
          ))}
          {grid.map((row, day) => (
            <div key={day} className="contents">
              <span className="flex items-center">{WEEKDAYS[day]}</span>
              {hours.map((hour) => (
                <Tooltip key={hour}>
                  <TooltipTrigger asChild>
                    <div
                      tabIndex={0}
                      role="img"
                      aria-label={`${WEEKDAYS[day]} ${hourLabel(hour)}: ${row[hour]} visits`}
                      className="h-7 rounded-[4px] bg-muted outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring"
                      style={row[hour] ? { background: shade(row[hour]) } : undefined}
                    />
                  </TooltipTrigger>
                  <TooltipContent>
                    <span className="font-semibold">{row[hour]}</span> visit{row[hour] === 1 ? "" : "s"} · {WEEKDAYS[day]}{" "}
                    {hourLabel(hour)}
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
        Fewer
        {RAMP.map((color) => (
          <span key={color} className="size-3 rounded-[3px]" style={{ background: color }} />
        ))}
        More
      </div>
    </div>
  );
}

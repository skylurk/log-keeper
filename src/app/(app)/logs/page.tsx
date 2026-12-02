import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { LocalTime } from "@/components/local-time";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listLogs, listOffices } from "@/lib/data";
import { requireAdmin } from "@/lib/session";
import { LOG_CATEGORIES, type LogCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Activity log" };

type Props = { searchParams: Promise<{ category?: string | string[]; before?: string | string[] }> };

export default function LogsPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const [, query] = await Promise.all([requireAdmin(), searchParams]);
  const category = LOG_CATEGORIES.find((item) => item.id === query.category)?.id as LogCategory | undefined;
  const before = typeof query.before === "string" ? query.before : undefined;
  const [{ entries, nextBefore }, offices] = await Promise.all([listLogs({ category, before }), listOffices()]);
  // Entries store the office name at the time; fall back to the current name when only the id was recorded.
  const officeOf = (entry: (typeof entries)[number]) =>
    entry.officeName ?? offices.find((office) => office.id === entry.officeId)?.name ?? null;
  const label = (id: string) => LOG_CATEGORIES.find((item) => item.id === id)?.label ?? id;
  const href = (next: { category?: string; before?: string }) => {
    const params = new URLSearchParams();
    if (next.category) params.set("category", next.category);
    if (next.before) params.set("before", next.before);
    const text = params.toString();
    return text ? `/logs?${text}` : "/logs";
  };

  return (
    <>
      <PageHeader
        title="Activity log"
        description="A permanent record of sign-ins, check-ins and every change to offices, forms and receptionists."
      />
      <nav aria-label="Filter by type" className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
        {[{ id: undefined, label: "All activity" }, ...LOG_CATEGORIES].map((item) => (
          <Link
            key={item.label}
            href={href({ category: item.id })}
            aria-current={category === item.id ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-sm transition-colors",
              category === item.id
                ? "border-primary bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {entries.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title={before ? "No matching activity on this page" : "No activity yet"}
          description={
            before
              ? "Keep going to look further back, or return to the latest entries."
              : "Actions are recorded here as people use Log Keeper."
          }
        />
      ) : (
        <Card className="overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="hidden sm:table-cell">When</TableHead>
                <TableHead>Activity</TableHead>
                <TableHead className="hidden md:table-cell">By</TableHead>
                <TableHead className="hidden lg:table-cell">Type</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((entry) => (
                <TableRow key={entry.id} className="align-top">
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">
                    <LocalTime iso={entry.at} />
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <p className="font-medium">{entry.summary}</p>
                    {entry.changes.length ? (
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                        {entry.changes.map((change, index) => (
                          <li key={index}>{change}</li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="mt-1 text-xs text-muted-foreground md:hidden">
                      {entry.actorName} · <span className="sm:hidden"><LocalTime iso={entry.at} /></span>
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <p>{entry.actorName}</p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {entry.actorRole}
                      {officeOf(entry) ? ` · ${officeOf(entry)}` : ""}
                    </p>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <Badge variant="secondary">{label(entry.category)}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <div className="mt-4 flex items-center justify-between gap-2">
        {before ? (
          <Button variant="outline" asChild>
            <Link href={href({ category })}>Latest</Link>
          </Button>
        ) : (
          <span />
        )}
        {nextBefore ? (
          <Button variant="outline" asChild>
            <Link href={href({ category, before: nextBefore })}>Older</Link>
          </Button>
        ) : null}
      </div>
    </>
  );
}

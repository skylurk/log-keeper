"use client";

import Link from "next/link";
import { useState } from "react";
import { ChartColumn, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type TableView = { columns: string[]; rows: (string | number)[][] };

/** A report card. Every chart can be flipped to a plain table of the same numbers. */
export function ChartCard({
  title,
  description,
  table,
  empty,
  className,
  children,
}: {
  title: string;
  description?: string;
  table?: TableView;
  /** Shown instead of the chart when there is nothing to plot. */
  empty?: string | false;
  className?: string;
  children: React.ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
        {table && !empty ? (
          <CardAction>
            <Button
              variant="ghost"
              size="icon"
              aria-pressed={asTable}
              aria-label={asTable ? `Show ${title} as a chart` : `Show ${title} as a table`}
              title={asTable ? "Show chart" : "Show table"}
              onClick={() => setAsTable((value) => !value)}
            >
              {asTable ? <ChartColumn /> : <Table2 />}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="min-w-0">
        {empty ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{empty}</p>
        ) : asTable && table ? (
          <div className="max-h-80 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {table.columns.map((column, index) => (
                    <TableHead key={column} className={index ? "text-right" : undefined}>
                      {column}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((row, rowIndex) => (
                  <TableRow key={rowIndex}>
                    {row.map((cell, index) => (
                      <TableCell key={index} className={index ? "text-right tabular-nums" : "whitespace-normal"}>
                        {cell}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

/** Ranked horizontal bars in one colour: the form for comparing named things by size. */
export function RankedBars({
  items,
  total,
  unit = "visits",
}: {
  items: { label: string; count: number; href?: string }[];
  /** When given, each bar's tooltip also shows its share of this total. */
  total?: number;
  unit?: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li
          key={item.label}
          title={`${item.label}: ${item.count} ${unit}${total ? ` (${Math.round((item.count / total) * 100)}%)` : ""}`}
          className="group grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-3 text-sm sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]"
        >
          {item.href ? (
            <Link href={item.href} className="truncate underline-offset-4 hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="truncate">{item.label}</span>
          )}
          <div className="flex items-center gap-2">
            <div
              className="h-4 min-w-0.5 rounded-r-[4px] bg-[var(--viz-1)] transition-opacity group-hover:opacity-80"
              style={{ width: `calc(${(item.count / max) * 100}% - 2.5rem)` }}
            />
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{item.count}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

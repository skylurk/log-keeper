"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

const FORMATS = {
  datetime: { dateStyle: "medium", timeStyle: "short" },
  time: { timeStyle: "short" },
  date: { dateStyle: "medium" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/** Shows a timestamp in the viewer's own time zone (the server renders UTC until hydration). */
export function LocalTime({ iso, format = "datetime" }: { iso: string; format?: keyof typeof FORMATS }) {
  const text = useSyncExternalStore(
    subscribe,
    () => new Intl.DateTimeFormat(undefined, FORMATS[format]).format(new Date(iso)),
    () => new Intl.DateTimeFormat("en-GB", { ...FORMATS[format], timeZone: "UTC" }).format(new Date(iso)) + " UTC",
  );
  return <time dateTime={iso}>{text}</time>;
}

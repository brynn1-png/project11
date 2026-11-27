"use client";

import { useEffect, useState } from "react";

const TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

const COMPACT_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric",
});

export function formatHeaderDateTime(value: Date) {
  return {
    time: TIME_FORMATTER.format(value),
    compactTime: COMPACT_TIME_FORMATTER.format(value),
    date: DATE_FORMATTER.format(value),
  };
}

export function HeaderDateTime() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    queueMicrotask(() => setNow(new Date()));
    const timer = window.setInterval(() => setNow(new Date()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!now) return <div className="h-10 w-[4.75rem] sm:w-48" aria-hidden="true" />;

  const formatted = formatHeaderDateTime(now);
  return (
    <time
      dateTime={now.toISOString()}
      aria-label={`Current date and time in Manila: ${formatted.date}, ${formatted.time}`}
      className="flex min-h-10 shrink-0 items-center text-right tabular-nums"
    >
      <span className="text-xs font-semibold text-[var(--foreground)] sm:hidden">{formatted.compactTime}</span>
      <span className="hidden sm:block">
        <span className="block text-sm font-bold leading-4 text-[var(--foreground)]">{formatted.time}</span>
        <span className="mt-0.5 block text-[0.6875rem] leading-4 text-[var(--muted-foreground)]">{formatted.date}</span>
      </span>
    </time>
  );
}

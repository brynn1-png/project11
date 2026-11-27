"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CalendarBlank, WarningCircle } from "@phosphor-icons/react";
import { loadDashboardPerformance } from "@/app/dashboard/actions";
import { DashboardCharts } from "@/components/dashboard-charts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getDashboardRange, type DashboardPerformance, type DashboardPeriod } from "@/lib/dashboard-period";
import { getDashboardPerformanceScope } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/auth/current-user";

const PERIODS: Array<{ value: DashboardPeriod; label: string }> = [
  { value: "today", label: "Today" },
  { value: "seven_days", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "custom", label: "Custom" },
];

function peso(value: number) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);
}

function formatRange(startDate: string, endDate: string) {
  const formatter = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });
  const start = formatter.format(new Date(`${startDate}T00:00:00+08:00`));
  const end = formatter.format(new Date(`${endDate}T00:00:00+08:00`));
  return startDate === endDate ? start : `${start} – ${end}`;
}

export function DashboardPerformancePanel({ role }: { role: CurrentUser["role"] }) {
  const [referenceTime] = useState(() => new Date());
  const todayRange = getDashboardRange("today", referenceTime);
  const defaultCustomRange = getDashboardRange("seven_days", referenceTime);
  const [period, setPeriod] = useState<DashboardPeriod>("today");
  const [range, setRange] = useState(todayRange);
  const [customStart, setCustomStart] = useState(defaultCustomRange.startDate);
  const [customEnd, setCustomEnd] = useState(defaultCustomRange.endDate);
  const [performance, setPerformance] = useState<DashboardPerformance | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [, startTransition] = useTransition();
  const requestId = useRef(0);

  useEffect(() => {
    const currentRequest = ++requestId.current;
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        const result = await loadDashboardPerformance(range);
        if (currentRequest !== requestId.current) return;
        setLoading(false);
        if (!result.ok) {
          setPerformance(null);
          setError(result.message);
          return;
        }
        setPerformance(result.performance);
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [range, startTransition]);

  function choosePeriod(nextPeriod: DashboardPeriod) {
    setPeriod(nextPeriod);
    setError("");
    if (nextPeriod !== "custom") {
      setLoading(true);
      setRange(getDashboardRange(nextPeriod, referenceTime));
    }
  }

  function applyCustomRange() {
    setLoading(true);
    setError("");
    setRange(getDashboardRange("custom", referenceTime, customStart, customEnd));
  }

  const customDays = (Date.parse(`${customEnd}T00:00:00Z`) - Date.parse(`${customStart}T00:00:00Z`)) / 86_400_000;
  const customInvalid = !customStart || !customEnd || customStart > customEnd || customEnd > todayRange.endDate || customDays > 365;
  const rangeLabel = formatRange(range.startDate, range.endDate);
  const performanceScope = getDashboardPerformanceScope(role);
  const metrics = performance
    ? performanceScope === "own_sales"
      ? [
          { label: "My sales", value: peso(performance.salesTotal) },
          { label: "My receipts", value: performance.receiptCount.toLocaleString("en-PH") },
          { label: "Items sold", value: performance.itemsSold.toLocaleString("en-PH") },
        ]
      : performanceScope === "inventory"
        ? [
          { label: "Units received", value: performance.unitsReceived.toLocaleString("en-PH") },
          { label: "Units released", value: performance.unitsReleased.toLocaleString("en-PH") },
        ]
        : [
          { label: "Sales", value: peso(performance.salesTotal) },
          { label: "Receipts", value: performance.receiptCount.toLocaleString("en-PH") },
          { label: "Items sold", value: performance.itemsSold.toLocaleString("en-PH") },
          { label: "Units received", value: performance.unitsReceived.toLocaleString("en-PH") },
          { label: "Units released", value: performance.unitsReleased.toLocaleString("en-PH") },
        ]
    : [];

  return (
    <section className="panel overflow-hidden" aria-labelledby="dashboard-performance-title">
      <header className="border-b border-[var(--border)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <h2 id="dashboard-performance-title" className="font-bold">Performance</h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">{rangeLabel} · Manila business time</p>
          </div>
          <div className="no-scrollbar -mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-1" role="group" aria-label="Dashboard period">
            {PERIODS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={period === option.value}
                className={cn(
                  "min-h-10 shrink-0 rounded-xl px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                  period === option.value ? "bg-[var(--accent-strong)] text-white" : "bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                )}
                onClick={() => choosePeriod(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {period === "custom" && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl bg-[var(--muted)] p-3 sm:flex-row sm:items-end">
            <label className="text-xs font-semibold text-[var(--muted-foreground)]">From<Input className="mt-1.5 bg-[var(--surface)]" type="date" value={customStart} max={customEnd || todayRange.endDate} onChange={(event) => setCustomStart(event.target.value)} /></label>
            <label className="text-xs font-semibold text-[var(--muted-foreground)]">To<Input className="mt-1.5 bg-[var(--surface)]" type="date" value={customEnd} min={customStart} max={todayRange.endDate} onChange={(event) => setCustomEnd(event.target.value)} /></label>
            <Button type="button" disabled={customInvalid} onClick={applyCustomRange}><CalendarBlank aria-hidden="true" />Apply range</Button>
            {customInvalid && <p className="text-xs text-amber-800">Choose up to 366 days ending today or earlier.</p>}
          </div>
        )}
      </header>

      {error && <div className="p-5 pb-0 sm:px-6"><Alert variant="destructive"><WarningCircle /><AlertTitle>Performance unavailable</AlertTitle><AlertDescription>{error}</AlertDescription></Alert></div>}

      {loading && !performance ? (
        <div aria-label="Loading dashboard performance"><div className={cn("grid border-b border-[var(--border)]", performanceScope === "inventory" ? "sm:grid-cols-2" : "sm:grid-cols-3 xl:grid-cols-5")}>{Array.from({ length: performanceScope === "inventory" ? 2 : performanceScope === "own_sales" ? 3 : 5 }, (_, index) => <div key={index} className="p-4 sm:p-5"><Skeleton className="h-3 w-20" /><Skeleton className="mt-3 h-7 w-28" /></div>)}</div><div className="p-5 sm:p-6"><Skeleton className="h-[260px] w-full rounded-xl" /></div></div>
      ) : performance ? (
        <>
          <div className={cn("grid border-b border-[var(--border)]", performanceScope === "inventory" ? "sm:grid-cols-2" : "sm:grid-cols-3", performanceScope === "store" && "xl:grid-cols-5")} aria-live="polite">
            {metrics.map((metric, index) => <div key={metric.label} className={cn("p-4 sm:p-5", index > 0 && "border-t border-[var(--border)] sm:border-l sm:border-t-0")}><p className="text-xs font-semibold text-[var(--muted-foreground)]">{metric.label}</p><p className="mt-1 text-xl font-bold tracking-[-0.02em]">{metric.value}</p></div>)}
          </div>
          {performanceScope !== "own_sales" && <div className={cn("p-5 transition-opacity sm:p-6", loading && "opacity-55")} aria-busy={loading}>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-bold">Stock movement</h3><p className="mt-1 text-xs text-[var(--muted-foreground)]">Aggregated from complete inventory and sales records</p></div><div className="flex gap-4 text-xs"><span><strong className="text-[var(--foreground)]">+{performance.unitsReceived}</strong> <span className="text-[var(--muted-foreground)]">received</span></span><span><strong className="text-[var(--foreground)]">−{performance.unitsReleased}</strong> <span className="text-[var(--muted-foreground)]">released</span></span></div></div>
            <DashboardCharts variant="movement" points={performance.points} bucket={range.bucket} rangeLabel={rangeLabel} />
          </div>}
        </>
      ) : null}
    </section>
  );
}

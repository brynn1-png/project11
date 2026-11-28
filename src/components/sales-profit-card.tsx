"use client";

import { useEffect, useState } from "react";
import { Coins } from "@phosphor-icons/react";
import { loadSalesProfitSummary, type SalesProfitSummary } from "@/app/dashboard/actions";
import { Skeleton } from "@/components/ui/skeleton";

function peso(value: number) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);
}

export function SalesProfitCard() {
  const [summary, setSummary] = useState<SalesProfitSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void loadSalesProfitSummary().then((result) => {
      if (!active) return;
      setLoading(false);
      if (!result.ok) { setError(result.message); return; }
      setSummary(result.summary);
    });
    return () => { active = false; };
  }, []);

  const margin = summary && summary.salesRevenue > 0 ? (summary.grossProfit / summary.salesRevenue) * 100 : 0;

  return <div className="group relative border-t border-[var(--border)] p-5 sm:border-l sm:p-6 xl:border-t-0">
    <button type="button" className="block w-full rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-4" aria-describedby={summary ? "sales-profit-breakdown" : undefined} disabled={!summary}>
      <span className="flex items-center justify-between gap-4"><span className="text-xs font-semibold text-[var(--muted-foreground)]">Total sold value</span><Coins size={19} className="text-[var(--accent)]" aria-hidden="true" /></span>
      {loading ? <Skeleton className="mt-4 h-9 w-32" /> : <span className="mt-4 block text-2xl font-bold tracking-[-0.03em] sm:text-3xl">{summary ? peso(summary.salesRevenue) : "Unavailable"}</span>}
      <span className="mt-1 block text-xs text-[var(--muted-foreground)]">{error || "Hover or tap to view the breakdown"}</span>
    </button>

    {summary && <div id="sales-profit-breakdown" role="tooltip" className="invisible absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(30rem,calc(100vw-2.5rem))] translate-y-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 opacity-0 shadow-[0_18px_50px_rgba(12,45,33,.16)] transition-[opacity,transform,visibility] duration-150 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100">
      <p className="font-bold">Sales profit breakdown</p>
      <p className="mt-1 text-xs text-[var(--muted-foreground)]">Actual totals from all completed sales.</p>
      <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4">
        <Metric label="Units sold" value={summary.unitsSold.toLocaleString("en-PH")} />
        <Metric label="Sales revenue" value={peso(summary.salesRevenue)} />
        <Metric label="Supplier cost" value={peso(summary.supplierCost)} />
        <Metric label="Gross profit" value={peso(summary.grossProfit)} accent={summary.grossProfit >= 0} />
        <Metric label="Gross margin" value={`${margin.toFixed(1)}%`} />
      </dl>
      <p className="mt-4 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-foreground)]">Gross profit is revenue minus the recorded supplier cost of sold units.</p>
    </div>}
  </div>;
}

function Metric({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return <div><dt className="text-[11px] font-semibold text-[var(--muted-foreground)]">{label}</dt><dd className={`mt-0.5 font-bold ${accent ? "text-[var(--accent-strong)]" : ""}`}>{value}</dd></div>;
}

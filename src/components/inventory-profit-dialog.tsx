"use client";

import { useEffect, useMemo, useState } from "react";
import { WarningCircle } from "@phosphor-icons/react";
import { loadPotentialInventoryProfit, type InventoryProfitRow } from "@/app/dashboard/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

function peso(value: number) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);
}

export function InventoryProfitDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [rows, setRows] = useState<InventoryProfitRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true); setError("");
    void loadPotentialInventoryProfit().then((result) => {
      if (!active) return;
      setLoading(false);
      if (!result.ok) { setRows([]); setError(result.message); return; }
      setRows(result.rows);
    });
    return () => { active = false; };
  }, [open]);

  const totals = useMemo(() => rows.reduce((sum, row) => ({
    units: sum.units + row.sellableQuantity,
    revenue: sum.revenue + row.potentialRevenue,
    cost: sum.cost + row.inventoryCost,
    profit: sum.profit + row.potentialGrossProfit,
  }), { units: 0, revenue: 0, cost: 0, profit: 0 }), [rows]);
  const margin = totals.revenue > 0 ? (totals.profit / totals.revenue) * 100 : 0;

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] max-w-3xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden p-0">
      <DialogHeader className="border-b border-[var(--border)] px-5 py-5 sm:px-6"><DialogTitle>Potential inventory profit</DialogTitle><DialogDescription>Estimated gross profit if every currently sellable unit is sold at its listed price.</DialogDescription></DialogHeader>
      <div className="overflow-y-auto">
        {loading ? <div className="grid gap-5 p-5 sm:p-6"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-20 rounded-xl" />)}</div><Skeleton className="h-72 rounded-xl" /></div> : error ? <div className="p-5 sm:p-6"><Alert variant="destructive"><WarningCircle /><AlertTitle>Estimate unavailable</AlertTitle><AlertDescription>{error}</AlertDescription></Alert></div> : rows.length === 0 ? <div className="grid min-h-64 place-items-center p-6 text-center"><div><p className="font-bold">No sellable inventory</p><p className="mt-1 text-sm text-[var(--muted-foreground)]">Potential profit will appear after eligible stock is received.</p></div></div> : <>
          <dl className="grid border-b border-[var(--border)] sm:grid-cols-2 xl:grid-cols-5"><div className="p-4 sm:p-5"><dt className="text-xs font-semibold text-[var(--muted-foreground)]">Sellable units</dt><dd className="mt-1 text-xl font-bold">{totals.units.toLocaleString("en-PH")}</dd></div><div className="border-t border-[var(--border)] p-4 sm:border-l sm:border-t-0 sm:p-5"><dt className="text-xs font-semibold text-[var(--muted-foreground)]">Possible revenue</dt><dd className="mt-1 text-xl font-bold">{peso(totals.revenue)}</dd></div><div className="border-t border-[var(--border)] p-4 sm:p-5 xl:border-l xl:border-t-0"><dt className="text-xs font-semibold text-[var(--muted-foreground)]">Inventory cost</dt><dd className="mt-1 text-xl font-bold">{peso(totals.cost)}</dd></div><div className="border-t border-[var(--border)] p-4 sm:border-l sm:p-5 xl:border-t-0"><dt className="text-xs font-semibold text-[var(--muted-foreground)]">Potential gross profit</dt><dd className={`mt-1 text-xl font-bold ${totals.profit < 0 ? "text-red-700" : "text-[var(--accent-strong)]"}`}>{peso(totals.profit)}</dd></div><div className="border-t border-[var(--border)] p-4 sm:p-5 xl:border-l xl:border-t-0"><dt className="text-xs font-semibold text-[var(--muted-foreground)]">Estimated margin</dt><dd className="mt-1 text-xl font-bold">{margin.toFixed(1)}%</dd></div></dl>
        </>}
      </div>
      <DialogFooter className="border-t border-[var(--border)] px-5 py-4 sm:px-6"><p className="mr-auto max-w-2xl text-left text-xs text-[var(--muted-foreground)]">Estimate excludes expired, damaged, isolated, and unavailable stock. It is gross profit before operating expenses, discounts, and taxes.</p><Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Close</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { summarizeDashboardRows, type DashboardDatabaseRow, type DashboardPerformance } from "@/lib/dashboard-period";
import { logFailure } from "@/lib/diagnostics";
import { consumeRateLimit, rateLimitMessage } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

const dashboardRangeSchema = z.object({
  startDate: z.iso.date("Start date is invalid."),
  endDate: z.iso.date("End date is invalid."),
  bucket: z.enum(["day", "month"]),
}).superRefine((value, context) => {
  if (value.startDate > value.endDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after the start date." });
    return;
  }
  const days = (Date.parse(`${value.endDate}T00:00:00Z`) - Date.parse(`${value.startDate}T00:00:00Z`)) / 86_400_000;
  if (days > 365) context.addIssue({ code: "custom", path: ["endDate"], message: "Choose a range of 366 days or fewer." });
});

export async function loadDashboardPerformance(input: {
  startDate: string;
  endDate: string;
  bucket: "day" | "month";
}): Promise<{ ok: true; performance: DashboardPerformance } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "dashboard:view")) {
    return { ok: false, message: "Dashboard access is required." };
  }

  const parsed = dashboardRangeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Review the dashboard date range." };
  }

  const limit = await consumeRateLimit("reports_read");
  if (!limit.allowed) return { ok: false, message: rateLimitMessage(limit) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_dashboard_performance", {
    p_start_date: parsed.data.startDate,
    p_end_date: parsed.data.endDate,
    p_bucket: parsed.data.bucket,
  });

  if (error) {
    await logFailure({ source: "server_action", operation: "loadDashboardPerformance", error, actorId: user.id });
    return {
      ok: false,
      message: error.message.includes("schema cache")
        ? "Apply the latest database migration to use dashboard date filters."
        : "Dashboard performance could not be loaded.",
    };
  }

  return { ok: true, performance: summarizeDashboardRows((data ?? []) as DashboardDatabaseRow[]) };
}

export type InventoryProfitRow = {
  productId: string;
  productCode: string;
  productName: string;
  stockUnit: string;
  sellableQuantity: number;
  potentialRevenue: number;
  inventoryCost: number;
  potentialGrossProfit: number;
};

type InventoryProfitDatabaseRow = {
  product_id: string;
  product_code: string;
  product_name: string;
  stock_unit: string;
  sellable_quantity: number | string;
  potential_revenue: number | string;
  inventory_cost: number | string;
  potential_gross_profit: number | string;
};

export async function loadPotentialInventoryProfit(): Promise<{ ok: true; rows: InventoryProfitRow[] } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "reports:view_costs")) {
    return { ok: false, message: "Administrator or manager access is required to view inventory costs." };
  }
  const limit = await consumeRateLimit("reports_read");
  if (!limit.allowed) return { ok: false, message: rateLimitMessage(limit) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_inventory_profit_potential");
  if (error) {
    await logFailure({ source: "server_action", operation: "loadInventoryProfitPotential", error, actorId: user.id });
    return { ok: false, message: error.message.includes("schema cache") ? "Apply the latest database migration to view potential inventory profit." : "Potential inventory profit could not be loaded." };
  }
  return {
    ok: true,
    rows: ((data ?? []) as InventoryProfitDatabaseRow[]).map((row) => ({
      productId: row.product_id,
      productCode: row.product_code,
      productName: row.product_name,
      stockUnit: row.stock_unit,
      sellableQuantity: Number(row.sellable_quantity),
      potentialRevenue: Number(row.potential_revenue),
      inventoryCost: Number(row.inventory_cost),
      potentialGrossProfit: Number(row.potential_gross_profit),
    })),
  };
}

"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { logFailure } from "@/lib/diagnostics";
import { hasPermission } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { consumeRateLimit, databaseRateLimitMessage, rateLimitMessage } from "@/lib/security/rate-limit";
import { recordSaleSchema, type RecordSaleInput } from "@/lib/validation/sales";
import { z } from "zod";

export type ConfirmedSaleReceipt = {
  saleNumber: string;
  totalAmount: number;
  paymentMethod: "cash";
  cashReceived: number;
  changeDue: number;
  soldAt: string;
  cashierName: string;
  notes?: string;
  items: Array<{ productName: string; barcode: string; quantity: number; unitPrice: number; lineTotal: number }>;
};

type RecordedSaleRow = {
  sale_number: number | string; total_amount: number | string; payment_method: "cash";
  cash_received: number | string; change_due: number | string; sold_at: string; cashier_name: string;
  notes: string | null; items: Array<{ product_name: string; barcode: string; quantity: number | string; unit_price: number | string; line_total: number | string }>;
};

export type RecordSaleResult =
  | { ok: true; receipt: ConfirmedSaleReceipt; remittanceReopened: boolean; businessDayReopened: boolean }
  | { ok: false; message: string };

export async function recordSale(input: RecordSaleInput): Promise<RecordSaleResult> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "sales:record")) {
    return { ok: false, message: "Your account is not allowed to record sales." };
  }

  const parsed = recordSaleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Review the sale and try again." };
  }

  const supabase = await createClient();
  const { data: remittanceBefore } = await supabase.rpc("get_cashier_remittance_summaries", { p_limit: 1 });
  const previousRemittance = user.role === "cashier" ? ((remittanceBefore ?? []) as Array<{ store_status: string; remitted_at: string | null }>)[0] : undefined;
  const { data, error } = await supabase.rpc("record_sale", {
    p_idempotency_key: parsed.data.idempotencyKey,
    p_items: parsed.data.items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
    p_notes: parsed.data.notes || null,
    p_cash_received: parsed.data.cashReceived,
  });

  if (error) {
    await logFailure({ source: "server_action", operation: "recordSale", error, actorId: user.id });
    const limited = databaseRateLimitMessage(error);
    if (limited) return { ok: false, message: limited };
    if (error.message.includes("p_cash_received") || error.message.includes("schema cache")) return { ok: false, message: "Apply the latest database migration before recording cash payments." };
    if (error.message.includes("Insufficient sellable stock")) return { ok: false, message: error.message };
    if (error.message.includes("Cash received")) return { ok: false, message: error.message };
    if (error.message.includes("business day is not open")) return { ok: false, message: "Today’s sales have already been verified and are closed." };
    if (error.message.includes("already been remitted")) return { ok: false, message: "Apply the latest database migration to continue selling after remittance." };
    return { ok: false, message: "The sale could not be confirmed. Inventory was not changed. Refresh and try again." };
  }

  const row = (Array.isArray(data) ? data[0] : data) as RecordedSaleRow | null;
  if (!row) return { ok: false, message: "The database did not return a sale confirmation." };

  let remittanceReopened = false;
  let businessDayReopened = false;
  if (previousRemittance?.remitted_at) {
    const { data: remittanceAfter } = await supabase.rpc("get_cashier_remittance_summaries", { p_limit: 1 });
    const currentRemittance = ((remittanceAfter ?? []) as Array<{ store_status: string; remitted_at: string | null }>)[0];
    remittanceReopened = currentRemittance?.store_status === "open" && currentRemittance.remitted_at === null;
    businessDayReopened = previousRemittance.store_status === "pending_review" && currentRemittance?.store_status === "open";
  }

  revalidatePath("/");

  return {
    ok: true,
    remittanceReopened,
    businessDayReopened,
    receipt: {
      saleNumber: String(row.sale_number), totalAmount: Number(row.total_amount), paymentMethod: row.payment_method,
      cashReceived: Number(row.cash_received), changeDue: Number(row.change_due), soldAt: row.sold_at,
      cashierName: row.cashier_name, notes: row.notes ?? undefined,
      items: row.items.map((item) => ({ productName: item.product_name, barcode: item.barcode, quantity: Number(item.quantity), unitPrice: Number(item.unit_price), lineTotal: Number(item.line_total) })),
    },
  };
}

export type ReturnableSaleItem = {
  saleItemId: string;
  productName: string;
  barcode: string;
  quantitySold: number;
  quantityReturned: number;
  unitPrice: number;
  soldAt: string;
};

type ReturnableSaleRow = { sale_item_id: string; product_name: string; barcode: string; quantity_sold: number | string; quantity_returned: number | string; unit_price: number | string; sold_at: string };
type RecentSaleRow = { sale_number: number | string; sold_at: string; cashier_name: string; item_count: number | string; total_amount: number | string; returnable_quantity: number | string; has_pending_return: boolean };
type BusinessDayRow = { id: string; business_date: string; status: BusinessDaySummary["status"]; sale_count: number | string; item_count: number | string; gross_total: number | string; return_count: number | string };
type PendingReturnRow = { id: string; business_day_id: string; return_number: number | string; sale_number: number | string; reason: string; requested_by_name: string; requested_at: string; item_count: number | string; items: Array<{ product_name: string; quantity: number | string; disposition: "restock" | "damaged" | "expired" }> };

export async function findSaleForReturn(saleNumber: number): Promise<{ ok: true; items: ReturnableSaleItem[] } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "returns:request")) return { ok: false, message: "Your account is not allowed to process returns." };
  if (!Number.isSafeInteger(saleNumber) || saleNumber < 1) return { ok: false, message: "Enter a valid sale number." };
  const limit = await consumeRateLimit("sales_read");
  if (!limit.allowed) return { ok: false, message: rateLimitMessage(limit) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_sale_for_return", { p_sale_number: saleNumber });
  if (error) await logFailure({ source: "server_action", operation: "findSaleForReturn", error, actorId: user.id });
  if (error || !data?.length) return { ok: false, message: "No completed sale was found with that number." };
  return { ok: true, items: (data as ReturnableSaleRow[]).map((row) => ({
    saleItemId: row.sale_item_id,
    productName: row.product_name,
    barcode: row.barcode,
    quantitySold: Number(row.quantity_sold),
    quantityReturned: Number(row.quantity_returned),
    unitPrice: Number(row.unit_price),
    soldAt: row.sold_at,
  })) };
}

export type RecentSaleSummary = {
  saleNumber: string;
  soldAt: string;
  cashierName: string;
  itemCount: number;
  totalAmount: number;
  returnableQuantity: number;
  hasPendingReturn: boolean;
};

export async function listRecentSales(): Promise<{ ok: true; sales: RecentSaleSummary[] } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "returns:request")) {
    return { ok: false, message: "Your account is not allowed to view sales for returns." };
  }
  const limit = await consumeRateLimit("sales_read");
  if (!limit.allowed) return { ok: false, message: rateLimitMessage(limit) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_recent_sales", { p_limit: 50 });
  if (error) {
    await logFailure({ source: "server_action", operation: "getRecentSales", error, actorId: user.id });
    return { ok: false, message: "Recent sales could not be loaded. You can still search by sale number." };
  }

  return {
    ok: true,
    sales: ((data ?? []) as RecentSaleRow[]).map((row) => ({
      saleNumber: String(row.sale_number),
      soldAt: row.sold_at,
      cashierName: row.cashier_name,
      itemCount: Number(row.item_count),
      totalAmount: Number(row.total_amount),
      returnableQuantity: Number(row.returnable_quantity),
      hasPendingReturn: row.has_pending_return,
    })),
  };
}

const returnRequestSchema = z.object({
  saleNumber: z.number().int().positive(),
  reason: z.string().trim().min(2, "Enter a return reason.").max(160),
  notes: z.string().trim().max(500).optional(),
  items: z.array(z.object({
    saleItemId: z.uuid(),
    quantity: z.number().int().positive(),
    disposition: z.enum(["restock", "damaged", "expired"]),
  })).min(1, "Select at least one returned item."),
}).superRefine((value, context) => {
  const saleItemIds = new Set<string>();
  value.items.forEach((item, index) => {
    if (saleItemIds.has(item.saleItemId)) {
      context.addIssue({ code: "custom", path: ["items", index, "saleItemId"], message: "Each returned item can only appear once." });
    }
    saleItemIds.add(item.saleItemId);
  });
});

export async function requestSaleReturn(input: z.infer<typeof returnRequestSchema>): Promise<{ ok: true; returnNumber: string } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "returns:request")) return { ok: false, message: "Your account is not allowed to process returns." };
  const parsed = returnRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Review the return request." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_sale_return", {
    p_sale_number: parsed.data.saleNumber,
    p_items: parsed.data.items.map((item) => ({ sale_item_id: item.saleItemId, quantity: item.quantity, disposition: item.disposition })),
    p_reason: parsed.data.reason,
    p_notes: parsed.data.notes || null,
  });
  if (error) {
    await logFailure({ source: "server_action", operation: "requestSaleReturn", error, actorId: user.id });
    const limited = databaseRateLimitMessage(error);
    if (limited) return { ok: false, message: limited };
    return { ok: false, message: error.message.includes("exceeds") ? error.message : "The return request could not be recorded." };
  }
  revalidatePath("/");
  return { ok: true, returnNumber: String(data) };
}

export type BusinessDaySummary = { id: string; businessDate: string; status: "open" | "pending_review" | "verified"; saleCount: number; itemCount: number; grossTotal: number; returnCount: number };
export type CashierRemittanceSummary = { businessDayId: string; businessDate: string; storeStatus: BusinessDaySummary["status"]; cashierId: string; cashierName: string; saleCount: number; itemCount: number; grossTotal: number; remittedAt: string | null; canReopen: boolean };
export type BusinessDaySale = { saleNumber: string; soldAt: string; cashierName: string; totalAmount: number; items: Array<{ productName: string; quantity: number; unitPrice: number; lineTotal: number }> };
export type PendingReturnSummary = { id: string; businessDayId: string; returnNumber: string; saleNumber: string; reason: string; requestedBy: string; requestedAt: string; itemCount: number; items: Array<{ productName: string; quantity: number; disposition: "restock" | "damaged" | "expired" }> };

type BusinessDaySaleRow = { sale_number: number | string; sold_at: string; cashier_name: string; total_amount: number | string; items: Array<{ product_name: string; quantity: number | string; unit_price: number | string; line_total: number | string }> };
type CashierRemittanceRow = { business_day_id: string; business_date: string; store_status: CashierRemittanceSummary["storeStatus"]; cashier_id: string; cashier_name: string; sale_count: number | string; item_count: number | string; gross_total: number | string; remitted_at: string | null; can_reopen: boolean };

export async function loadBusinessDaySales(id: string): Promise<{ ok: true; sales: BusinessDaySale[] } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || (!hasPermission(user.role, "sales:verify") && !hasPermission(user.role, "sales:remit"))) return { ok: false, message: "Daily sales access is required." };
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, message: "Daily sales record is invalid." };
  const limit = await consumeRateLimit("history_read");
  if (!limit.allowed) return { ok: false, message: rateLimitMessage(limit) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_business_day_sales", { p_business_day_id: parsed.data });
  if (error) {
    await logFailure({ source: "server_action", operation: "getBusinessDaySales", error, actorId: user.id });
    return { ok: false, message: "Sales for this day could not be loaded." };
  }
  return { ok: true, sales: ((data ?? []) as BusinessDaySaleRow[]).map((row) => ({
    saleNumber: String(row.sale_number), soldAt: row.sold_at, cashierName: row.cashier_name,
    totalAmount: Number(row.total_amount),
    items: row.items.map((item) => ({ productName: item.product_name, quantity: Number(item.quantity), unitPrice: Number(item.unit_price), lineTotal: Number(item.line_total) })),
  })) };
}

export async function loadSalesVerification(): Promise<{ days: BusinessDaySummary[]; remittances: CashierRemittanceSummary[]; returns: PendingReturnSummary[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user || (!hasPermission(user.role, "sales:verify") && !hasPermission(user.role, "sales:remit"))) return { days: [], remittances: [], returns: [], error: "Daily sales access is required." };
  const limit = await consumeRateLimit("history_read");
  if (!limit.allowed) return { days: [], remittances: [], returns: [], error: rateLimitMessage(limit) };
  const supabase = await createClient();
  const canVerify = hasPermission(user.role, "sales:verify");
  const [remittancesResult, daysResult, returnsResult] = await Promise.all([
    supabase.rpc("get_cashier_remittance_summaries", { p_limit: 14 }),
    canVerify ? supabase.rpc("get_business_day_summaries", { p_limit: 14 }) : Promise.resolve({ data: [], error: null }),
    canVerify ? supabase.rpc("get_pending_return_summaries") : Promise.resolve({ data: [], error: null }),
  ]);
  if (remittancesResult.error || daysResult.error || returnsResult.error) {
    await Promise.all([remittancesResult.error, daysResult.error, returnsResult.error].filter((error) => error !== null).map((error) => logFailure({ source: "server_action", operation: "loadSalesVerification", error, actorId: user.id })));
    return { days: [], remittances: [], returns: [], error: "Daily verification data could not be loaded. Apply the latest database migration if this feature was just updated." };
  }
  return {
    days: ((daysResult.data ?? []) as BusinessDayRow[]).map((row) => ({ id: row.id, businessDate: row.business_date, status: row.status, saleCount: Number(row.sale_count), itemCount: Number(row.item_count), grossTotal: Number(row.gross_total), returnCount: Number(row.return_count) })),
    remittances: ((remittancesResult.data ?? []) as CashierRemittanceRow[]).map((row) => ({ businessDayId: row.business_day_id, businessDate: row.business_date, storeStatus: row.store_status, cashierId: row.cashier_id, cashierName: row.cashier_name, saleCount: Number(row.sale_count), itemCount: Number(row.item_count), grossTotal: Number(row.gross_total), remittedAt: row.remitted_at, canReopen: row.can_reopen })),
    returns: ((returnsResult.data ?? []) as PendingReturnRow[]).map((row) => ({ id: row.id, businessDayId: row.business_day_id, returnNumber: String(row.return_number), saleNumber: String(row.sale_number), reason: row.reason, requestedBy: row.requested_by_name, requestedAt: row.requested_at, itemCount: Number(row.item_count), items: row.items.map((item) => ({ productName: item.product_name, quantity: Number(item.quantity), disposition: item.disposition })) })),
  };
}

export async function submitCashierRemittance(dayId: string) {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "sales:remit")) return { ok: false, message: "Cashier access is required." };
  const parsed = z.uuid().safeParse(dayId);
  if (!parsed.success) return { ok: false, message: "Daily sales record is invalid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_cashier_remittance", { p_business_day_id: parsed.data });
  if (error) { await logFailure({ source: "server_action", operation: "submitCashierRemittance", error, actorId: user.id }); return { ok: false, message: databaseRateLimitMessage(error) ?? error.message }; }
  revalidatePath("/");
  return { ok: true, message: "Your daily sales have been remitted for review." };
}

export async function reopenCashierRemittance(dayId: string, cashierId: string) {
  const user = await getCurrentUser();
  if (!user || user.role !== "administrator") return { ok: false, message: "Administrator access is required." };
  const day = z.uuid().safeParse(dayId);
  const cashier = z.uuid().safeParse(cashierId);
  if (!day.success || !cashier.success) return { ok: false, message: "Cashier remittance request is invalid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_cashier_remittance", { p_business_day_id: day.data, p_cashier_id: cashier.data });
  if (error) { await logFailure({ source: "server_action", operation: "reopenCashierRemittance", error, actorId: user.id }); return { ok: false, message: databaseRateLimitMessage(error) ?? error.message }; }
  revalidatePath("/");
  return { ok: true, message: "Cashier remittance reopened. The cashier can record a missed sale." };
}

export async function changeBusinessDayStatus(id: string, action: "submit" | "verify") {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "sales:verify")) return { ok: false, message: "Manager access is required." };
  const parsed = z.uuid().safeParse(id);
  const parsedAction = z.enum(["submit", "verify"]).safeParse(action);
  if (!parsed.success || !parsedAction.success) return { ok: false, message: "Daily sales verification request is invalid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc(parsedAction.data === "submit" ? "submit_business_day" : "verify_business_day", { p_business_day_id: parsed.data });
  if (error) { await logFailure({ source: "server_action", operation: parsedAction.data === "submit" ? "submitBusinessDay" : "verifyBusinessDay", error, actorId: user.id }); return { ok: false, message: databaseRateLimitMessage(error) ?? error.message }; }
  revalidatePath("/");
  return { ok: true, message: parsedAction.data === "submit" ? "Daily sales record submitted for review." : "Daily sales record verified." };
}

export async function reviewSaleReturn(id: string, approve: boolean) {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "sales:verify")) return { ok: false, message: "Manager access is required." };
  const parsed = z.uuid().safeParse(id);
  const parsedApproval = z.boolean().safeParse(approve);
  if (!parsed.success || !parsedApproval.success) return { ok: false, message: "Return review request is invalid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_sale_return", { p_return_id: parsed.data, p_approve: parsedApproval.data });
  if (error) { await logFailure({ source: "server_action", operation: "reviewSaleReturn", error, actorId: user.id }); return { ok: false, message: databaseRateLimitMessage(error) ?? error.message }; }
  revalidatePath("/");
  return { ok: true, message: parsedApproval.data ? "Return approved and eligible stock restored." : "Return rejected." };
}

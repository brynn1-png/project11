export type DashboardPeriod = "today" | "seven_days" | "month" | "year" | "custom";

export type DashboardBucket = "day" | "month";

export type DashboardDatabaseRow = {
  bucket_start: string;
  sales_total: number | string;
  receipt_count: number | string;
  items_sold: number | string;
  units_received: number | string;
  units_released: number | string;
};

export type DashboardPerformance = {
  salesTotal: number;
  receiptCount: number;
  itemsSold: number;
  unitsReceived: number;
  unitsReleased: number;
  points: Array<{ bucketStart: string; received: number; released: number }>;
};

const MANILA_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function offsetDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function getDashboardRange(period: DashboardPeriod, now: Date, customStart?: string, customEnd?: string) {
  const today = MANILA_DATE.format(now);
  const startDate = period === "seven_days"
    ? offsetDate(today, -6)
    : period === "month"
      ? `${today.slice(0, 8)}01`
      : period === "year"
        ? `${today.slice(0, 4)}-01-01`
        : period === "custom"
          ? customStart ?? today
          : today;
  const endDate = period === "custom" ? customEnd ?? today : today;
  const days = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000;
  return { startDate, endDate, bucket: (days > 30 ? "month" : "day") as DashboardBucket };
}

export function summarizeDashboardRows(rows: DashboardDatabaseRow[]): DashboardPerformance {
  return rows.reduce<DashboardPerformance>((summary, row) => {
    const salesTotal = Number(row.sales_total);
    const receiptCount = Number(row.receipt_count);
    const itemsSold = Number(row.items_sold);
    const received = Number(row.units_received);
    const released = Number(row.units_released);
    summary.salesTotal += salesTotal;
    summary.receiptCount += receiptCount;
    summary.itemsSold += itemsSold;
    summary.unitsReceived += received;
    summary.unitsReleased += released;
    summary.points.push({ bucketStart: row.bucket_start, received, released });
    return summary;
  }, { salesTotal: 0, receiptCount: 0, itemsSold: 0, unitsReceived: 0, unitsReleased: 0, points: [] });
}

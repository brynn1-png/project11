import { describe, expect, it } from "vitest";
import { getDashboardRange, summarizeDashboardRows } from "@/lib/dashboard-period";

const manilaNow = new Date("2026-11-27T16:30:00.000Z");

describe("getDashboardRange", () => {
  it.each([
    ["today", "2026-11-28", "2026-11-28", "day"],
    ["seven_days", "2026-11-22", "2026-11-28", "day"],
    ["month", "2026-11-01", "2026-11-28", "day"],
    ["year", "2026-01-01", "2026-11-28", "month"],
  ] as const)("resolves %s in Manila", (preset, startDate, endDate, bucket) => {
    expect(getDashboardRange(preset, manilaNow)).toMatchObject({ startDate, endDate, bucket });
  });

  it("uses monthly buckets for custom ranges longer than 31 days", () => {
    expect(getDashboardRange("custom", manilaNow, "2026-01-01", "2026-11-28")).toMatchObject({
      startDate: "2026-01-01",
      endDate: "2026-11-28",
      bucket: "month",
    });
  });
});

describe("summarizeDashboardRows", () => {
  it("converts database values and totals the selected period", () => {
    expect(summarizeDashboardRows([
      { bucket_start: "2026-11-27", sales_total: "1200.50", receipt_count: "2", items_sold: "7", units_received: "10", units_released: "7" },
      { bucket_start: "2026-11-28", sales_total: "800.25", receipt_count: "1", items_sold: "3", units_received: "4", units_released: "3" },
    ])).toEqual({
      salesTotal: 2000.75,
      receiptCount: 3,
      itemsSold: 10,
      unitsReceived: 14,
      unitsReleased: 10,
      points: [
        { bucketStart: "2026-11-27", received: 10, released: 7 },
        { bucketStart: "2026-11-28", received: 4, released: 3 },
      ],
    });
  });
});

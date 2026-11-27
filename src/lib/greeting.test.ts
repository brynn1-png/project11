import { describe, expect, it } from "vitest";
import { getManilaGreeting } from "@/lib/greeting";

describe("getManilaGreeting", () => {
  it.each([
    ["2026-11-28T03:59:00.000Z", "Good morning"],
    ["2026-11-28T04:00:00.000Z", "Good afternoon"],
    ["2026-11-28T09:59:00.000Z", "Good afternoon"],
    ["2026-11-28T10:00:00.000Z", "Good evening"],
  ])("returns the Manila greeting for %s", (timestamp, expected) => {
    expect(getManilaGreeting(new Date(timestamp))).toBe(expected);
  });
});

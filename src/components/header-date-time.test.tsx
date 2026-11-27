import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("HeaderDateTime", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("formats the current Manila date and 12-hour time", async () => {
    const { formatHeaderDateTime } = await import("@/components/header-date-time");

    expect(formatHeaderDateTime(new Date("2026-11-28T02:42:18Z"))).toEqual({
      time: "10:42:18 AM",
      compactTime: "10:42 AM",
      date: "Saturday, November 28, 2026",
    });
  });

  it("updates the displayed clock every second", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-28T02:42:18Z"));
    const { HeaderDateTime } = await import("@/components/header-date-time");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => root.render(<HeaderDateTime />));
    expect(container.textContent).toContain("10:42:18 AM");

    await act(async () => vi.advanceTimersByTime(1_000));
    expect(container.textContent).toContain("10:42:19 AM");

    await act(async () => root.unmount());
  });
});

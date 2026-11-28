"use client";

import { useMemo, useState } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { cn } from "@/lib/utils";
import { getStockStatus, type Product } from "@/lib/types";

ChartJS.register(ArcElement, BarElement, CategoryScale, Legend, LineElement, LinearScale, PointElement, Tooltip);

const textColor = "#5b6a5e";
const gridColor = "#e7eee3";

type DashboardChartsProps =
  | { variant: "movement"; points: Array<{ bucketStart: string; received: number; released: number }>; bucket: "day" | "month"; rangeLabel: string }
  | { variant: "health"; products: Product[] };

export function DashboardCharts(props: DashboardChartsProps) {
  const [movementChartType, setMovementChartType] = useState<"bar" | "line">("bar");
  const movement = useMemo(() => {
    if (props.variant !== "movement") return { labels: [], received: [], released: [] };
    const formatter = new Intl.DateTimeFormat("en-PH", props.bucket === "month"
      ? { month: "short", year: "2-digit", timeZone: "Asia/Manila" }
      : { month: "short", day: "numeric", timeZone: "Asia/Manila" });
    return {
      labels: props.points.map((point) => formatter.format(new Date(`${point.bucketStart}T00:00:00+08:00`))),
      received: props.points.map((point) => point.received),
      released: props.points.map((point) => point.released),
    };
  }, [props]);

  const health = useMemo(() => {
    const counts = { inStock: 0, lowStock: 0, outOfStock: 0 };
    if (props.variant !== "health") return counts;
    for (const product of props.products) {
      const status = getStockStatus(product);
      if (status === "In Stock") counts.inStock += 1;
      if (status === "Low Stock") counts.lowStock += 1;
      if (status === "Out of Stock") counts.outOfStock += 1;
    }
    return counts;
  }, [props]);

  const movementData: ChartData<"bar"> = {
    labels: movement.labels,
    datasets: [
      {
        label: "Received",
        data: movement.received,
        backgroundColor: "#167a43",
        borderRadius: 5,
        borderSkipped: false,
        maxBarThickness: 24,
      },
      {
        label: "Released",
        data: movement.released,
        backgroundColor: "#f0b429",
        borderRadius: 5,
        borderSkipped: false,
        maxBarThickness: 24,
      },
    ],
  };

  const movementLineData: ChartData<"line"> = {
    labels: movement.labels,
    datasets: [
      {
        label: "Received",
        data: movement.received,
        borderColor: "#167a43",
        backgroundColor: "#167a43",
        pointBackgroundColor: "#167a43",
        pointRadius: 3,
        pointHoverRadius: 5,
        tension: 0.25,
      },
      {
        label: "Released",
        data: movement.released,
        borderColor: "#f0b429",
        backgroundColor: "#f0b429",
        pointBackgroundColor: "#f0b429",
        pointRadius: 3,
        pointHoverRadius: 5,
        tension: 0.25,
      },
    ],
  };

  const movementOptions: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { intersect: false, mode: "index" },
    plugins: {
      legend: {
        align: "start",
        labels: { color: textColor, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: "rectRounded" },
      },
      tooltip: {
        callbacks: { label: (context) => ` ${context.dataset.label}: ${context.parsed.y} units` },
      },
    },
    scales: {
      x: { stacked: false, border: { display: false }, grid: { display: false }, ticks: { color: textColor } },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: gridColor },
        ticks: { color: textColor, precision: 0 },
      },
    },
  };

  const movementLineOptions: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { intersect: false, mode: "index" },
    plugins: {
      legend: {
        align: "start",
        labels: { color: textColor, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: "rectRounded" },
      },
      tooltip: {
        callbacks: { label: (context) => ` ${context.dataset.label}: ${context.parsed.y} units` },
      },
    },
    scales: {
      x: { border: { display: false }, grid: { display: false }, ticks: { color: textColor } },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: gridColor },
        ticks: { color: textColor, precision: 0 },
      },
    },
  };

  const healthData: ChartData<"doughnut"> = {
    labels: ["Healthy", "Low stock", "Out of stock"],
    datasets: [{
      data: [health.inStock, health.lowStock, health.outOfStock],
      backgroundColor: ["#167a43", "#f0b429", "#cf1f27"],
      borderColor: "#ffffff",
      borderWidth: 3,
      hoverOffset: 4,
    }],
  };

  const healthOptions: ChartOptions<"doughnut"> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "68%",
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (context) => ` ${context.label}: ${context.parsed} products` } },
    },
  };

  const totalMovement = movement.received.reduce((sum, value) => sum + value, 0)
    + movement.released.reduce((sum, value) => sum + value, 0);

  if (props.variant === "movement") {
    return (
      <>
        <div className="relative h-[260px] sm:h-[300px]">
          {totalMovement > 0 ? (
            <>
              <div className="absolute right-0 top-0 z-10 flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 shadow-sm" role="group" aria-label="Chart type">
                {(["bar", "line"] as const).map((chartType) => (
                  <button
                    key={chartType}
                    type="button"
                    aria-label={`Show ${chartType} chart`}
                    aria-pressed={movementChartType === chartType}
                    className={cn(
                      "min-h-8 rounded-md px-2.5 text-xs font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      movementChartType === chartType
                        ? "bg-[var(--accent-strong)] text-white"
                        : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]",
                    )}
                    onClick={() => setMovementChartType(chartType)}
                  >
                    {chartType}
                  </button>
                ))}
              </div>
              {movementChartType === "bar" ? (
                <Bar
                  data={movementData}
                  options={movementOptions}
                  role="img"
                  aria-label={`Bar chart of units received and released for ${props.rangeLabel}`}
                />
              ) : (
                <Line
                  data={movementLineData}
                  options={movementLineOptions}
                  role="img"
                  aria-label={`Line chart of units received and released for ${props.rangeLabel}`}
                />
              )}
            </>
          ) : (
            <div className="grid h-full place-items-center rounded-xl bg-[var(--muted)] px-6 text-center">
              <div>
                <p className="text-sm font-semibold">No stock movement in this period</p>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">Choose another period or record new stock activity.</p>
              </div>
            </div>
          )}
        </div>
        <span className="sr-only">
          {props.rangeLabel}: {movement.received.reduce((sum, value) => sum + value, 0)} units received and {movement.released.reduce((sum, value) => sum + value, 0)} units released.
        </span>
      </>
    );
  }

  return (
    <>
      <div className="relative mx-auto h-[190px] w-full max-w-[240px]">
        {props.products.length > 0 ? (
          <Doughnut
            data={healthData}
            options={healthOptions}
            role="img"
            aria-label={`Inventory health chart: ${health.inStock} healthy, ${health.lowStock} low-stock, and ${health.outOfStock} out-of-stock products`}
          />
        ) : (
          <div className="grid h-full place-items-center rounded-full border border-dashed border-[var(--border)] text-center text-xs text-[var(--muted-foreground)]">No products yet</div>
        )}
        {props.products.length > 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center" aria-hidden="true">
            <div><strong className="block text-2xl tracking-[-0.03em]">{props.products.length}</strong><span className="text-[11px] text-[var(--muted-foreground)]">products</span></div>
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <ChartKey color="bg-[var(--accent)]" label="Healthy" value={health.inStock} />
        <ChartKey color="bg-amber-400" label="Low" value={health.lowStock} />
        <ChartKey color="bg-[var(--destructive)]" label="Out" value={health.outOfStock} />
      </div>
    </>
  );
}

function ChartKey({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="min-w-0">
      <span className={`mx-auto mb-1.5 block size-2 rounded-sm ${color}`} aria-hidden="true" />
      <strong className="block text-sm">{value}</strong>
      <span className="block truncate text-[11px] text-[var(--muted-foreground)]">{label}</span>
    </div>
  );
}

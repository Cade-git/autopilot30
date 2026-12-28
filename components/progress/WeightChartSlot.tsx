"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChunkRetryButton, retryableImport } from "@/components/ui/LazyChunk";
import { afterIdle } from "@/lib/idle";
import type { WeightPoint } from "@/lib/calc";
import type { UnitSystem } from "@/lib/types";
import { WeightChartPlaceholder } from "./WeightChartPlaceholder";

interface Props {
  points: WeightPoint[];
  goalKg: number;
  units: UnitSystem;
}

const loadWeightChart = retryableImport(() =>
  import("@/components/progress/WeightChart").then((mod) => mod.WeightChart),
);

class ChartErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {}
  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

function ChartLoadError({
  points,
  goalKg,
  units,
  onRetry,
}: Props & { onRetry: () => void }) {
  return (
    <div className="relative">
      <WeightChartPlaceholder points={points} goalKg={goalKg} units={units} />
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <span className="pointer-events-auto">
          <ChunkRetryButton onRetry={onRetry} />
        </span>
      </div>
    </div>
  );
}

/** Client-only Recharts slot. Placeholder matches the loaded chart so CLS stays 0. */
export function WeightChartSlot(props: Props) {
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((n) => n + 1);

  useEffect(() => afterIdle(() => loadWeightChart.prefetch()), []);

  const WeightChart = useMemo(
    () =>
      dynamic(() => loadWeightChart.load().then((component) => ({ default: component })), {
        ssr: false,
        loading: () => <WeightChartPlaceholder points={props.points} goalKg={props.goalKg} units={props.units} />,
      }),
    // Recreate after a failed chunk so tap-to-retry can import again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attempt],
  );

  return (
    <ChartErrorBoundary
      key={attempt}
      fallback={<ChartLoadError {...props} onRetry={retry} />}
    >
      <WeightChart {...props} />
    </ChartErrorBoundary>
  );
}

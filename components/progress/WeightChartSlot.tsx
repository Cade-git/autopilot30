"use client";

import { useEffect, useState, type ComponentType } from "react";
import { ChunkRetryButton, retryableImport } from "@/components/ui/LazyChunk";
import { recoverFromChunkError } from "@/lib/chunkLoad";
import { afterLoadIdle } from "@/lib/idle";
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

/** Client-only Recharts slot. Placeholder matches the loaded chart so CLS stays 0. */
export function WeightChartSlot(props: Props) {
  const [attempt, setAttempt] = useState(0);
  const [Chart, setChart] = useState<ComponentType<Props> | null>(null);
  const [failed, setFailed] = useState(false);

  const retry = () => {
    setFailed(false);
    setChart(null);
    setAttempt((n) => n + 1);
  };

  useEffect(() => afterLoadIdle(() => loadWeightChart.prefetch()), []);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    void loadWeightChart
      .load()
      .then((component) => {
        if (!cancelled) setChart(() => component);
      })
      .catch((error: unknown) => {
        void recoverFromChunkError(error).then((result) => {
          if (!cancelled && result === "retry") setFailed(true);
        });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    const onOnline = () => {
      if (failed) retry();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [failed]);

  if (Chart) {
    const Loaded = Chart;
    return <Loaded {...props} />;
  }

  return (
    <div className="relative">
      <WeightChartPlaceholder {...props} />
      {failed && (
        <div className="absolute inset-x-0 bottom-4 grid min-h-11 place-items-center">
          <ChunkRetryButton onRetry={retry} />
        </div>
      )}
    </div>
  );
}

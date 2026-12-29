"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import {
  CHUNK_LOAD_RETRY,
  recoverFromChunkError,
  retryableImport,
} from "@/lib/chunkLoad";

export { CHUNK_LOAD_RETRY, retryableImport };

export function ChunkRetryButton({ onRetry, className = "" }: { onRetry: () => void; className?: string }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 min-w-11 items-center justify-center px-3 text-sm font-semibold text-action ${className}`.trim()}
      onClick={onRetry}
    >
      {CHUNK_LOAD_RETRY}
    </button>
  );
}

/** Load a client chunk on demand, with offline retry and a one-shot deploy reload. */
export function lazyClient<P extends object>(
  loader: { load: () => Promise<ComponentType<P>> },
  loading?: () => ReactNode,
  errorFallback?: (onRetry: () => void) => ReactNode,
) {
  function Lazy(props: P) {
    const [attempt, setAttempt] = useState(0);
    const [Comp, setComp] = useState<ComponentType<P> | null>(null);
    const [failed, setFailed] = useState(false);
    const retry = () => {
      setFailed(false);
      setComp(null);
      setAttempt((n) => n + 1);
    };

    useEffect(() => {
      let cancelled = false;
      setFailed(false);
      void loader
        .load()
        .then((component) => {
          if (!cancelled) setComp(() => component);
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

    if (failed) return errorFallback?.(retry) ?? <ChunkRetryButton onRetry={retry} />;
    if (!Comp) return loading?.() ?? null;
    const Loaded = Comp;
    return <Loaded {...props} />;
  }
  Lazy.displayName = "LazyClient";
  return Lazy;
}

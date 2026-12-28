"use client";

import dynamic from "next/dynamic";
import { Component, useMemo, useState, type ComponentType, type ReactNode } from "react";

export const CHUNK_LOAD_RETRY = "Couldn't load — tap to retry";

/** Dedupes in-flight imports and clears a failed load so tap-to-retry can try again. */
export function retryableImport<T>(factory: () => Promise<T>): {
  load: () => Promise<T>;
  prefetch: () => void;
} {
  let pending: Promise<T> | null = null;
  const load = () => {
    if (!pending) {
      pending = factory().catch((error: unknown) => {
        pending = null;
        throw error;
      });
    }
    return pending;
  };
  return {
    load,
    prefetch: () => {
      void load().catch(() => {
        // Offline prefetch must not surface as an unhandled rejection.
      });
    },
  };
}

export function ChunkRetryButton({ onRetry, className = "" }: { onRetry: () => void; className?: string }) {
  return (
    <button
      type="button"
      className={`min-h-11 text-sm font-semibold text-action ${className}`.trim()}
      onClick={onRetry}
    >
      {CHUNK_LOAD_RETRY}
    </button>
  );
}

class ChunkErrorBoundary extends Component<
  { onRetry: () => void; fallback?: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // Keep chunk failures inside this boundary so they never become unhandled errors.
  }

  render() {
    if (this.state.failed) {
      return this.props.fallback ?? <ChunkRetryButton onRetry={this.props.onRetry} />;
    }
    return this.props.children;
  }
}

/** next/dynamic wrapper that survives an offline chunk miss with tap-to-retry. */
export function lazyClient<P extends object>(
  loader: { load: () => Promise<ComponentType<P>> },
  loading?: () => ReactNode,
  errorFallback?: (onRetry: () => void) => ReactNode,
) {
  function Lazy(props: P) {
    const [attempt, setAttempt] = useState(0);
    const retry = () => setAttempt((n) => n + 1);
    const Comp = useMemo(
      () =>
        dynamic(() => loader.load().then((component) => ({ default: component })), {
          ssr: false,
          loading,
        }),
      [attempt],
    );
    return (
      <ChunkErrorBoundary key={attempt} onRetry={retry} fallback={errorFallback?.(retry)}>
        <Comp {...props} />
      </ChunkErrorBoundary>
    );
  }
  Lazy.displayName = "LazyClient";
  return Lazy;
}

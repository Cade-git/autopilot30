import { buildsDiffer, clientBuildId, parseVersionPayload } from "./update";

export const CHUNK_LOAD_RETRY = "Couldn't load, tap to retry";
export const CHUNK_RELOAD_KEY = "easyLean.chunkReloadBuild";
export const CHUNK_UPDATE_EVENT = "easyLean:chunk-update";
export const CHUNK_LOAD_TIMEOUT_MS = 8_000;
export const SHARE_OFFLINE_COPY = "You're offline. Try again when connected.";

export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  return /ChunkLoadError|Loading chunk|dynamically imported module|Failed to fetch|Importing a module script failed|error loading/i.test(message);
}

export function shouldReloadForMissingChunk(input: {
  online: boolean;
  newerVersionAvailable: boolean;
  alreadyReloaded: boolean;
}): boolean {
  return input.online && input.newerVersionAvailable && !input.alreadyReloaded;
}

export function readChunkReloadGuard(storage?: Pick<Storage, "getItem"> | null): string | null {
  try {
    return storage?.getItem(CHUNK_RELOAD_KEY) ?? null;
  } catch {
    return null;
  }
}

export function writeChunkReloadGuard(storage: Pick<Storage, "setItem"> | null | undefined, buildId: string): void {
  try {
    storage?.setItem(CHUNK_RELOAD_KEY, buildId);
  } catch {
    // Private mode can block storage; the in-memory reload guard still applies for this page.
  }
}

export function chunkReloadAlreadyUsed(storage: Pick<Storage, "getItem"> | null | undefined, buildId: string): boolean {
  return Boolean(buildId) && readChunkReloadGuard(storage) === buildId;
}

async function fetchRemoteBuildId(): Promise<string | null> {
  if (typeof fetch !== "function") return null;
  for (const url of ["/api/version", "/version"]) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) continue;
      const id = parseVersionPayload(await response.json());
      if (id) return id;
    } catch {
      // Offline or blocked.
    }
  }
  return null;
}

/** If a hashed chunk 404s after a deploy, reload once onto the new HTML. */
export async function recoverFromChunkError(error: unknown): Promise<"reloaded" | "retry"> {
  if (isBrowserOffline()) return "retry";
  const remoteId = await fetchRemoteBuildId();
  const localId = clientBuildId();
  const newer = buildsDiffer(localId, remoteId);
  const storage = typeof window === "undefined" ? null : window.sessionStorage;
  const guardId = remoteId || localId;
  if (
    shouldReloadForMissingChunk({
      online: true,
      newerVersionAvailable: newer,
      alreadyReloaded: chunkReloadAlreadyUsed(storage, guardId),
    })
  ) {
    writeChunkReloadGuard(storage, guardId);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(CHUNK_UPDATE_EVENT, { detail: { buildId: remoteId } }));
      window.setTimeout(() => window.location.reload(), 2400);
    }
    return "reloaded";
  }
  return "retry";
}

export function withTimeout<T>(promise: Promise<T>, ms = CHUNK_LOAD_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error("timeout"), { name: "ChunkLoadError" })), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Dedupes in-flight imports and clears a failed load so tap-to-retry can try again. */
export function retryableImport<T>(factory: () => Promise<T>): {
  load: () => Promise<T>;
  prefetch: () => void;
} {
  let pending: Promise<T> | null = null;
  const load = () => {
    if (!pending) {
      pending = withTimeout(factory()).catch((error: unknown) => {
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

/**
 * Download a deferred module without keeping a rejected promise around.
 * The bundler still evaluates on import(); callers must run this after the load window.
 */
export function warmImport(factory: () => Promise<unknown>): void {
  void factory().catch(() => {});
}

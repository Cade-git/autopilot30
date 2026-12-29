import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHUNK_LOAD_RETRY,
  CHUNK_RELOAD_KEY,
  chunkReloadAlreadyUsed,
  isChunkLoadError,
  recoverFromChunkError,
  retryableImport,
  shouldReloadForMissingChunk,
  writeChunkReloadGuard,
} from "@/lib/chunkLoad";
import { shouldReloadOnControllerChange } from "@/lib/update";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("lazy chunk errors", () => {
  it("recognizes chunk load failures and keeps a  tap-to-retry label", () => {
    expect(CHUNK_LOAD_RETRY).toBe("Couldn't load, tap to retry");
    expect(isChunkLoadError(new Error("Failed to fetch dynamically imported module"))).toBe(true);
    expect(isChunkLoadError(new Error("ChunkLoadError: Loading chunk 12 failed"))).toBe(true);
    expect(isChunkLoadError(new Error("meal not found"))).toBe(false);
  });

  it("retries a failed import instead of caching the rejection", async () => {
    const factory = vi.fn()
      .mockRejectedValueOnce(new Error("Failed to fetch dynamically imported module"))
      .mockResolvedValueOnce("chart");
    const loader = retryableImport(factory);
    await expect(loader.load()).rejects.toThrow(/dynamically imported module/);
    await expect(loader.load()).resolves.toBe("chart");
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it("reloads once when a chunk is missing and a newer build is live", async () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("sessionStorage", storage);
    vi.stubGlobal("window", {
      sessionStorage: storage,
      dispatchEvent: vi.fn(),
      location: { reload },
      setTimeout: (fn: () => void) => {
        fn();
        return 0;
      },
    });
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ buildId: "bbbb222" }),
    })));
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "aaaa111");

    expect(
      shouldReloadForMissingChunk({ online: true, newerVersionAvailable: true, alreadyReloaded: false }),
    ).toBe(true);

    await expect(recoverFromChunkError(new Error("Loading chunk 9 failed"))).resolves.toBe("reloaded");
    expect(storage.data[CHUNK_RELOAD_KEY]).toBe("bbbb222");
    expect(reload).toHaveBeenCalledTimes(1);

    await expect(recoverFromChunkError(new Error("Loading chunk 9 failed"))).resolves.toBe("retry");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(chunkReloadAlreadyUsed(storage, "bbbb222")).toBe(true);
  });

  it("does not reload for a chunk miss while offline or on the same build", async () => {
    expect(shouldReloadForMissingChunk({ online: false, newerVersionAvailable: true, alreadyReloaded: false })).toBe(false);
    expect(shouldReloadForMissingChunk({ online: true, newerVersionAvailable: false, alreadyReloaded: false })).toBe(false);

    vi.stubGlobal("navigator", { onLine: false });
    await expect(recoverFromChunkError(new Error("Failed to fetch"))).resolves.toBe("retry");
  });

  it("still refuses to reload on the first service-worker claim", () => {
    expect(shouldReloadOnControllerChange({ hadController: false, updateRequested: false })).toBe(false);
    expect(shouldReloadOnControllerChange({ hadController: true, updateRequested: true })).toBe(true);
    writeChunkReloadGuard(memoryStorage(), "bbbb222");
  });
});

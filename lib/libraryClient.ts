import { LIBRARY_KEY } from "./config";
import { setLibrary, libraryVersion, type Library } from "./data/library";
import { takeEarly } from "./ui/early";

const isLibrary = (v: unknown): v is Library => {
  const library = v as Partial<Library> | null;
  return !!library && typeof library.version === "string" && library.version !== "" && Array.isArray(library.meals) && library.meals.length > 0 && Array.isArray(library.fastFood);
};

/** The whole library, not the handful of meals the signed-out pages use. */
export const fullLibraryLoaded = () => libraryVersion() !== "" && libraryVersion() !== "sample";

/** Reads the saved copy. True when there was one. */
export function openSavedLibrary(): boolean {
  if (fullLibraryLoaded()) return true;
  try {
    const saved = JSON.parse(window.localStorage.getItem(LIBRARY_KEY) ?? "null") as unknown;
    if (!isLibrary(saved)) return false;
    setLibrary(saved);
    return true;
  } catch {
    return false; // blocked or damaged: it is downloaded again
  }
}

/** Gets the current library when it changed. "same" also when there is no connection but this device has a copy. */
export async function refreshLibrary(): Promise<"new" | "same" | "failed"> {
  const have = fullLibraryLoaded() ? libraryVersion() : "";
  try {
    const res = (have ? null : await takeEarly("library")) ?? await fetch(`/api/library${have ? `?v=${encodeURIComponent(have)}` : ""}`);
    if (res.status === 204) return "same";
    const library = res.ok ? ((await res.json()) as unknown) : null;
    if (!isLibrary(library)) return have ? "same" : "failed";
    if (library.version === have) return "same";
    setLibrary(library);
    try {
      window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(library));
    } catch {
      // Full or blocked storage: it still works until the app is closed.
    }
    return "new";
  } catch {
    return have ? "same" : "failed";
  }
}

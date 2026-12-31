import { askServerNext } from "./savedPages";

/** Remembers the deploy the banner already offered, so it never comes back for that id. */
export const UPDATE_SEEN_KEY = "easyLean.updateSeenBuildId";
/** Session-only hide after ×; localStorage still records the deploy as seen. */
export const UPDATE_SESSION_DISMISS_KEY = "easyLean.updateBannerSessionDismissed";
export const VERSION_POLL_MS = 5 * 60 * 1000;
export const NAV_PATHS = ["/today", "/meals", "/groceries", "/progress", "/settings"] as const;

export function clientBuildId(env?: Record<string, string | undefined>): string {
  if (env) {
    return env.NEXT_PUBLIC_BUILD_ID || env.VERCEL_GIT_COMMIT_SHA || env.VERCEL_DEPLOYMENT_ID || "dev";
  }
  return process.env.NEXT_PUBLIC_BUILD_ID || process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || "dev";
}

/** True when the live deploy is a different id from the one this page loaded with. */
export function buildsDiffer(clientId: string, remoteId: string | null | undefined): boolean {
  if (!clientId || !remoteId) return false;
  return clientId !== remoteId;
}

export function updateAvailable(input: {
  clientBuildId: string;
  remoteBuildId?: string | null;
  waitingWorker?: boolean;
}): boolean {
  return Boolean(input.waitingWorker) || buildsDiffer(input.clientBuildId, input.remoteBuildId);
}

/** The id we store as seen: the new deploy when we know it, otherwise a waiting-worker stand-in. */
export function deployIdForUpdate(input: {
  clientBuildId: string;
  remoteBuildId?: string | null;
  waitingWorker?: boolean;
}): string {
  if (input.remoteBuildId && buildsDiffer(input.clientBuildId, input.remoteBuildId)) return input.remoteBuildId;
  if (input.waitingWorker) return input.remoteBuildId || `${input.clientBuildId}:waiting-sw`;
  return input.remoteBuildId || input.clientBuildId;
}

export function readSeenBuildId(storage?: Pick<Storage, "getItem"> | null): string | null {
  try {
    return storage?.getItem(UPDATE_SEEN_KEY) ?? null;
  } catch {
    return null;
  }
}

export function writeSeenBuildId(storage: Pick<Storage, "setItem"> | null | undefined, buildId: string): void {
  try {
    storage?.setItem(UPDATE_SEEN_KEY, buildId);
  } catch {
    // Private mode can block storage; this session still hides after dismiss.
  }
}

export function alreadySeenDeploy(seenId: string | null, deployId: string): boolean {
  return Boolean(deployId) && seenId === deployId;
}

export function readSessionDismissed(storage?: Pick<Storage, "getItem"> | null, deployId?: string): boolean {
  try {
    const value = storage?.getItem(UPDATE_SESSION_DISMISS_KEY);
    if (!value) return false;
    return !deployId || value === deployId || value === "1";
  } catch {
    return false;
  }
}

export function writeSessionDismissed(storage: Pick<Storage, "setItem"> | null | undefined, deployId: string): void {
  try {
    storage?.setItem(UPDATE_SESSION_DISMISS_KEY, deployId);
  } catch {
    // Session storage blocked: localStorage seen-id still covers reload.
  }
}

export function isAuthCallbackPath(pathname: string): boolean {
  const path = pathname.split("?")[0] ?? "";
  if (path === "/auth" || path.startsWith("/auth/")) return true;
  if (path === "/callback" || path.startsWith("/callback/")) return true;
  if (path.includes("/callback")) return true;
  if (path.startsWith("/api/auth")) return true;
  return false;
}

/** Routes where a refresh banner would interrupt setup, sign-in, demo, or filming. */
export function isSuppressedUpdatePath(pathname: string, search = ""): boolean {
  const path = (pathname || "").split("?")[0] ?? "";
  if (!path) return true;
  if (path === "/onboarding" || path.startsWith("/onboarding/")) return true;
  if (path === "/signin" || path.startsWith("/signin/")) return true;
  if (path === "/login" || path.startsWith("/login/")) return true;
  if (path === "/reset" || path.startsWith("/reset/")) return true;
  if (isAuthCallbackPath(path)) return true;
  if (path === "/demo" || path.startsWith("/demo/")) return true;
  if (path === "/film" || path.startsWith("/film/")) return true;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get("film") === "1" || params.get("demo") === "1") return true;
  return false;
}

export function shouldHoldUpdateBanner(input: {
  pathname: string;
  search?: string;
  demoSession?: boolean;
  filmingSession?: boolean;
  overlayOpen?: boolean;
  workoutActive?: boolean;
}): boolean {
  if (isSuppressedUpdatePath(input.pathname, input.search ?? "")) return true;
  if (input.demoSession || input.filmingSession || input.overlayOpen || input.workoutActive) return true;
  return false;
}

export function shouldShowUpdateBanner(input: {
  updateAvailable: boolean;
  held: boolean;
  seenBuildId: string | null;
  deployId: string;
  sessionDismissed?: boolean;
  alreadyVisible?: boolean;
}): boolean {
  if (input.alreadyVisible && input.updateAvailable && !input.held) return true;
  if (!input.updateAvailable || input.held) return false;
  if (!input.deployId) return false;
  if (alreadySeenDeploy(input.seenBuildId, input.deployId)) return false;
  if (input.sessionDismissed) return false;
  return true;
}

export function hasBottomNav(pathname: string): boolean {
  return (NAV_PATHS as readonly string[]).includes(pathname);
}

export function overlayIsOpen(root?: ParentNode | null): boolean {
  if (!root) return false;
  return Boolean(root.querySelector("dialog[open], [aria-modal='true']"));
}

export function parseVersionPayload(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const buildId = (data as { buildId?: unknown }).buildId;
  return typeof buildId === "string" && buildId.trim() ? buildId.trim() : null;
}

/** The build that is live now, or null when the server can't be reached. */
export async function fetchRemoteBuildId(): Promise<string | null> {
  const urls = ["/api/version", "/version"];
  for (const url of urls) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) continue;
      const id = parseVersionPayload(await response.json());
      if (id) return id;
    } catch {
      // Offline or blocked: try the other public path, then wait for the next check.
    }
  }
  return null;
}

/** The build this tab already reloaded for, so a reload never repeats. */
export const UPDATE_RELOADED_KEY = "easyLean.reloadedForBuildId";

/**
 * For when something broke on a page of an older release, such as a file that is no longer on the server: opens the
 * live release. Does nothing on the live release itself or without a connection.
 */
export async function reloadIfOutdated(): Promise<boolean> {
  const live = await fetchRemoteBuildId();
  if (!live || !buildsDiffer(clientBuildId(), live)) return false;
  try {
    if (window.sessionStorage.getItem(UPDATE_RELOADED_KEY) === live) return false;
    window.sessionStorage.setItem(UPDATE_RELOADED_KEY, live);
  } catch {
    return false;
  }
  await askServerNext();
  window.location.reload();
  return true;
}

/**
 * First install/claim has no previous controller. Reloading then loads every
 * document twice. A real update reloads only after the user taps Refresh.
 */
export function shouldReloadOnControllerChange(input: {
  hadController: boolean;
  updateRequested: boolean;
}): boolean {
  return input.hadController && input.updateRequested;
}

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GET as getApiVersion } from "@/app/api/version/route";
import { GET as getVersion } from "@/app/version/route";
import { resolveBuildId, shortBuildId } from "@/lib/buildId";
import {
  UPDATE_SEEN_KEY,
  alreadySeenDeploy,
  buildsDiffer,
  deployIdForUpdate,
  isSuppressedUpdatePath,
  parseVersionPayload,
  readSeenBuildId,
  shouldHoldUpdateBanner,
  shouldReloadOnControllerChange,
  shouldShowUpdateBanner,
  updateAvailable,
  writeSeenBuildId,
  writeSessionDismissed,
  readSessionDismissed,
} from "@/lib/update";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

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

describe("version comparison", () => {
  it("treats a different remote id as a new build and ignores blanks", () => {
    expect(buildsDiffer("aaa1111", "bbb2222")).toBe(true);
    expect(buildsDiffer("aaa1111", "aaa1111")).toBe(false);
    expect(buildsDiffer("aaa1111", "")).toBe(false);
    expect(buildsDiffer("aaa1111", null)).toBe(false);
    expect(updateAvailable({ clientBuildId: "aaa1111", remoteBuildId: "bbb2222" })).toBe(true);
    expect(updateAvailable({ clientBuildId: "aaa1111", remoteBuildId: "aaa1111" })).toBe(false);
    expect(updateAvailable({ clientBuildId: "aaa1111", waitingWorker: true })).toBe(true);
  });

  it("uses the remote id as the deploy key when the version changed", () => {
    expect(deployIdForUpdate({ clientBuildId: "old", remoteBuildId: "new" })).toBe("new");
    expect(deployIdForUpdate({ clientBuildId: "old", waitingWorker: true })).toBe("old:waiting-sw");
  });

  it("parses the public JSON payload", () => {
    expect(parseVersionPayload({ buildId: "abc1234ffff" })).toBe("abc1234ffff");
    expect(parseVersionPayload({ buildId: "" })).toBe(null);
    expect(parseVersionPayload(null)).toBe(null);
  });

  it("shortens the settings footer id to 7 characters", () => {
    expect(shortBuildId("abcdef123456")).toBe("abcdef1");
    expect(resolveBuildId({ NEXT_PUBLIC_BUILD_ID: "from-public", VERCEL_GIT_COMMIT_SHA: "from-sha" })).toBe("from-public");
    expect(resolveBuildId({ VERCEL_GIT_COMMIT_SHA: "from-sha", VERCEL_DEPLOYMENT_ID: "from-dep" })).toBe("from-sha");
    expect(resolveBuildId({ VERCEL_DEPLOYMENT_ID: "from-dep" })).toBe("from-dep");
    expect(resolveBuildId({})).toBe("dev");
  });
});

describe("once per deploy", () => {
  it("never re-shows after that deploy id was stored as seen", () => {
    const storage = memoryStorage();
    expect(
      shouldShowUpdateBanner({
        updateAvailable: true,
        held: false,
        seenBuildId: readSeenBuildId(storage),
        deployId: "deploy-2",
      }),
    ).toBe(true);
    writeSeenBuildId(storage, "deploy-2");
    expect(storage.data[UPDATE_SEEN_KEY]).toBe("deploy-2");
    expect(alreadySeenDeploy(readSeenBuildId(storage), "deploy-2")).toBe(true);
    expect(
      shouldShowUpdateBanner({
        updateAvailable: true,
        held: false,
        seenBuildId: readSeenBuildId(storage),
        deployId: "deploy-2",
      }),
    ).toBe(false);
    expect(
      shouldShowUpdateBanner({
        updateAvailable: true,
        held: false,
        seenBuildId: readSeenBuildId(storage),
        deployId: "deploy-3",
      }),
    ).toBe(true);
  });

  it("records a dismiss as seen so a reload of the same build stays quiet", () => {
    const local = memoryStorage();
    const session = memoryStorage();
    writeSeenBuildId(local, "deploy-2");
    writeSessionDismissed(session, "deploy-2");
    expect(readSessionDismissed(session, "deploy-2")).toBe(true);
    expect(
      shouldShowUpdateBanner({
        updateAvailable: true,
        held: false,
        seenBuildId: readSeenBuildId(local),
        deployId: "deploy-2",
        sessionDismissed: readSessionDismissed(session, "deploy-2"),
      }),
    ).toBe(false);
  });
});

describe("suppression", () => {
  it("holds the banner on onboarding, auth, demo, film, and callback routes", () => {
    expect(isSuppressedUpdatePath("/onboarding")).toBe(true);
    expect(isSuppressedUpdatePath("/onboarding/plan")).toBe(true);
    expect(isSuppressedUpdatePath("/onboarding/finish")).toBe(true);
    expect(isSuppressedUpdatePath("/signin")).toBe(true);
    expect(isSuppressedUpdatePath("/login")).toBe(true);
    expect(isSuppressedUpdatePath("/reset")).toBe(true);
    expect(isSuppressedUpdatePath("/api/auth/callback")).toBe(true);
    expect(isSuppressedUpdatePath("/auth/callback")).toBe(true);
    expect(isSuppressedUpdatePath("/demo")).toBe(true);
    expect(isSuppressedUpdatePath("/demo/plan")).toBe(true);
    expect(isSuppressedUpdatePath("/film")).toBe(true);
    expect(isSuppressedUpdatePath("/today", "?film=1")).toBe(true);
    expect(isSuppressedUpdatePath("/today")).toBe(false);
    expect(isSuppressedUpdatePath("/settings")).toBe(false);
  });

  it("holds while a demo, film session, sheet, or workout is active, then allows an app route", () => {
    expect(shouldHoldUpdateBanner({ pathname: "/today", demoSession: true })).toBe(true);
    expect(shouldHoldUpdateBanner({ pathname: "/today", filmingSession: true })).toBe(true);
    expect(shouldHoldUpdateBanner({ pathname: "/meals", overlayOpen: true })).toBe(true);
    expect(shouldHoldUpdateBanner({ pathname: "/today", workoutActive: true })).toBe(true);
    expect(shouldHoldUpdateBanner({ pathname: "/today" })).toBe(false);
    expect(
      shouldShowUpdateBanner({
        updateAvailable: true,
        held: true,
        seenBuildId: null,
        deployId: "deploy-2",
      }),
    ).toBe(false);
    expect(
      shouldShowUpdateBanner({
        updateAvailable: true,
        held: false,
        seenBuildId: null,
        deployId: "deploy-2",
      }),
    ).toBe(true);
  });
});

describe("service worker controller change", () => {
  it("does not reload on the first install claim when there was no controller", () => {
    expect(shouldReloadOnControllerChange({ hadController: false, updateRequested: false })).toBe(false);
    expect(shouldReloadOnControllerChange({ hadController: false, updateRequested: true })).toBe(false);
  });

  it("reloads for a real update only after the user taps Refresh", () => {
    expect(shouldReloadOnControllerChange({ hadController: true, updateRequested: false })).toBe(false);
    expect(shouldReloadOnControllerChange({ hadController: true, updateRequested: true })).toBe(true);
  });
});

describe("update plumbing", () => {
  it("serves a public no-store build id and keeps the banner off the service worker skip path", async () => {
    const api = await getApiVersion();
    const page = await getVersion();
    expect(api.headers.get("Cache-Control")).toContain("no-store");
    expect(page.headers.get("Cache-Control")).toContain("no-store");
    expect(await api.json()).toEqual({ buildId: resolveBuildId() });
    expect(await page.json()).toEqual({ buildId: resolveBuildId() });

    const sw = read("public/sw.js");
    expect(sw).toContain("SKIP_WAITING");
    expect(sw).toMatch(/addEventListener\("install"[\s\S]*?addEventListener\("message"/);
    expect(sw.slice(sw.indexOf('addEventListener("install"'), sw.indexOf('addEventListener("message"'))).not.toContain("skipWaiting");
    expect(sw).toContain('url.pathname === "/version"');

    const layout = read("app/layout.tsx");
    expect(layout).toContain("RouteProviders");
    expect(read("components/layout/AppShell.tsx")).toContain("<UpdateBanner />");
    expect(read("components/layout/LandingAppChrome.tsx")).toContain("<UpdateBanner />");
    expect(read("components/UpdateBanner.tsx")).toContain("shouldReloadOnControllerChange");
    expect(read("components/UpdateBanner.tsx")).toContain("hadController");
    expect(read("components/UpdateBanner.tsx")).toContain("CHUNK_UPDATE_EVENT");
    expect(read("public/sw.js")).toContain("/_next/static/");
    const swNav = sw.slice(sw.indexOf('request.mode === "navigate"'));
    expect(swNav).toContain("fetch(request)");
    expect(swNav.indexOf("fetch(request)")).toBeLessThan(swNav.indexOf("caches.match"));
    expect(read("app/settings/page.tsx")).toContain("shortBuildId()");
    expect(read("proxy.ts")).not.toContain("/api/version");
  });
});

/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loaded = vi.hoisted(() => ({ times: 0 }));
vi.mock("next/dynamic", () => ({ default: () => () => { loaded.times++; return null; } }));
vi.mock("@/lib/idle", () => ({ afterIdle: (fn: () => void) => { fn(); return () => {}; } }));

import { IdleSiteChrome } from "@/components/layout/IdleSiteChrome";
import { SignedInProvider } from "@/components/site/SignedIn";
import { STORAGE_KEY } from "@/lib/config";
import { config } from "@/proxy";

let root: Root;
const open = (signedIn: boolean) => act(async () => {
  root = createRoot(document.createElement("div"));
  root.render(createElement(SignedInProvider, { value: signedIn } as Parameters<typeof SignedInProvider>[0], createElement(IdleSiteChrome)));
});

describe("the sales page", () => {
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    loaded.times = 0;
    window.localStorage.clear();
  });
  afterEach(() => act(async () => root.unmount()));

  it("does not download the app for somebody new, also not after they tap", async () => {
    await open(false);
    await act(async () => void window.dispatchEvent(new Event("pointerdown")));
    expect(loaded.times).toBe(0);
  });

  it("does for somebody who is signed in, and for somebody with a plan on this phone", async () => {
    await open(true);
    expect(loaded.times).toBeGreaterThan(0);
    await act(async () => root.unmount());
    loaded.times = 0;
    window.localStorage.setItem(STORAGE_KEY, "{}");
    await open(false);
    expect(loaded.times).toBeGreaterThan(0);
  });
});

describe("files that are the same for everybody", () => {
  const checked = (path: string) => config.matcher.some((m) => new RegExp(`^${m}$`).test(path));
  it("skip the sign-in check, and nothing else does", () => {
    for (const path of ["/meals/el001.webp", "/meals/thumbs/el001.webp", "/icons/icon-192.png", "/_next/static/chunks/a.js"]) expect(checked(path), path).toBe(false);
    for (const path of ["/", "/meals", "/meals/import", "/meals/x.webp/import", "/meals/thumbs", "/meals/%2e%2e/today.webp", "/meals/a/b.webp", "/icons", "/today", "/api/access", "/sw.js", "/api/meals/el001.webp"]) expect(checked(path), path).toBe(true);
  });
});

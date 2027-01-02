/** @vitest-environment happy-dom */
import { act, createElement, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Drawn = { href: string; prefetch?: boolean; onTouchStart?: () => void };
const world = vi.hoisted(() => ({ links: [] as Drawn[] }));
vi.mock("next/link", () => ({ default: (props: Drawn) => { world.links.push(props); return null; } }));

import { CloseCtas, HeroCtas, PriceCtas } from "@/components/site/Ctas";
import { PlanProvider } from "@/components/site/PlanChoice";
import { SignedInProvider } from "@/components/site/SignedIn";
import { SiteNav } from "@/components/site/SiteNav";
import { StartLink } from "@/components/site/StartLink";
import { ToastProvider } from "@/components/ui/Toast";

let root: Root;
let idle: (() => void)[];
const show = () => act(async () => root.render(createElement(StartLink, { href: "/onboarding" }, "Get Started")));
const ahead = () => world.links.at(-1)!.prefetch;
const rest = () => act(async () => idle.splice(0).forEach((run) => run()));
const page = (state: DocumentReadyState) => vi.spyOn(document, "readyState", "get").mockReturnValue(state);

beforeEach(() => {
  idle = [];
  world.links = [];
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(window, { requestIdleCallback: (run: () => void) => idle.push(run), cancelIdleCallback: () => { idle = []; } });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Get Started on the landing page", () => {
  it("loads the quiz ahead, but only once the page itself has loaded and is quiet", async () => {
    page("interactive");
    await show();
    await rest();
    expect(ahead()).toBe(false);
    await act(async () => window.dispatchEvent(new Event("load")));
    expect(ahead()).toBe(false);
    await rest();
    expect(ahead()).toBe(true);
  });

  it("does so too when it is opened from another page, after the load event", async () => {
    page("complete");
    await show();
    await rest();
    expect(ahead()).toBe(true);
  });

  it("waits for the first touch on data saver", async () => {
    page("complete");
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    await show();
    await rest();
    expect(ahead()).toBe(false);
    await act(async () => world.links.at(-1)!.onTouchStart!());
    expect(ahead()).toBe(true);
  });

  it("is every Get Started there, and no link of somebody who is signed in", async () => {
    page("complete");
    const landing = (value: boolean) => act(async () => root.render(
      createElement(SignedInProvider, { value } as ComponentProps<typeof SignedInProvider>, createElement(ToastProvider, null, createElement(PlanProvider, null,
        createElement(SiteNav), createElement(HeroCtas), createElement(PriceCtas), createElement(CloseCtas))))));
    await landing(false);
    world.links = [];
    await rest();
    expect(world.links.map(({ href, prefetch }) => [href, prefetch])).toEqual(Array(4).fill(["/onboarding", true]));

    await act(async () => root.render(null));
    world.links = [];
    await landing(true);
    await rest();
    expect(new Set(world.links.map(({ href, prefetch }) => [href, prefetch].join()))).toEqual(new Set(["/today,"]));
  });
});

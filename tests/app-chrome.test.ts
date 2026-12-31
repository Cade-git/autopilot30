import { readFileSync } from "node:fs";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ScreenSkeleton } from "@/components/layout/ScreenSkeleton";
import { ShareTodayButton } from "@/components/share/ShareTodayButton";
import { createDemoState } from "@/lib/demoSeed";
import { localStorageAdapter } from "@/lib/storage/localStorageAdapter";
import { usedHere } from "@/lib/store";
import { readSavedSwitches, tabsToWarm } from "@/lib/ui/warmTabs";
import { Sheet, SheetError } from "@/components/ui/Sheet";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("loading shapes", () => {
  it("gives every tab its own shapes inside the real frame, clear of the desktop rail", () => {
    const pages = ["/today", "/meals", "/groceries", "/progress", "/settings"].map((pathname) =>
      renderToStaticMarkup(createElement(ScreenSkeleton, { pathname })));
    expect(new Set(pages).size).toBe(5);
    for (const html of pages) {
      expect(html).toContain("lg:pl-60");
      expect(html).toContain("app-topbar");
      expect(html).toContain('role="status"');
    }
  });
  it("still draws something for a screen it does not know", () => {
    expect(renderToStaticMarkup(createElement(ScreenSkeleton, { pathname: "/meals/import" }))).toContain("animate-pulse");
  });
});

describe("sheets", () => {
  it("keeps the title and Close on top while the content scrolls", () => {
    const html = renderToStaticMarkup(createElement(Sheet, { title: "Edit your plan", onClose: () => {} } as ComponentProps<typeof Sheet>, "Long content"));
    expect(html).toMatch(/^<dialog/);
    const head = html.slice(html.indexOf("sticky top-0"), html.indexOf("Long content"));
    expect(head).toContain("Edit your plan");
    expect(head).toContain('aria-label="Close"');
  });
  it("announces a failure inside the sheet, and shows nothing without one", () => {
    expect(renderToStaticMarkup(createElement(SheetError, null, "It didn't work."))).toContain('role="alert"');
    expect(renderToStaticMarkup(createElement(SheetError, null, null))).toBe("");
  });
  it("never answers a failed deletion or plan edit with a toast behind the sheet", () => {
    expect(read("components/account/AccountActions.tsx")).toContain(`setError("Your account wasn't deleted. Please try again.")`);
    expect(read("app/settings/page.tsx")).not.toContain("toast(failureText");
  });
  it("uses the browser's own modal for the workout player and the share card", () => {
    for (const file of ["components/today/WorkoutRunner.tsx", "components/share/ShareTodayButton.tsx"]) expect(read(file)).toContain("useModalDialog()");
    expect(ShareTodayButton).toBeTypeOf("function");
  });
});

describe("libraries that wait until they are needed", () => {
  it("keeps the picture and chart libraries out of the first download", () => {
    expect(read("lib/shareCard.ts")).not.toMatch(/^import .*html-to-image/m);
    expect(read("components/progress/WeightChart.tsx")).not.toContain("recharts");
  });
});

describe("contrast of small text", () => {
  const css = read("app/globals.css");
  const luminance = (token: string) => {
    const channels = new RegExp(`--${token}: (\\d+) (\\d+) (\\d+)`).exec(css)!.slice(1).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  it.each([
    ["future days", "muted", "inset", "components/progress/AdherenceSummary.tsx", "bg-inset text-muted"],
    ["missed days", "ink", "surface", "components/progress/AdherenceSummary.tsx", "bg-surface text-ink"],
    ["the cook-twice pill", "link", "pale", "components/meals/BatchPill.tsx", "text-link"],
    ["install steps", "link", "pale", "components/pwa/InstallGuideModal.tsx", "bg-brand-tint text-sm font-bold text-link"],
    ["the drawn Add to Home Screen row", "link", "pale", "components/pwa/InstallGuideModal.tsx", "font-semibold text-link"],
    ["liked foods", "link", "pale", "components/food/food-pref.css", "color: rgb(var(--link))"],
    ["the avoided food note", "streak-dark", "surface", "components/meals/DislikeNotes.tsx", "text-sm text-streak-dark"],
    ["edit my foods", "link", "inset", "components/meals/DislikeNotes.tsx", "font-semibold text-link"],
    ["delete", "streak-dark", "surface", "components/account/AccountActions.tsx", "text-streak-dark"],
  ])("%s reaches 4.5 to 1", (_, text, back, file, classes) => {
    const [dark, light] = [luminance(text), luminance(back)].sort((a, b) => a - b);
    expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(4.5);
    expect(read(file)).toContain(classes);
  });
});

describe("sales page", () => {
  it("leaves the meal library alone for somebody new, and never saves over an app opened in another tab", () => {
    expect(read("components/layout/LandingAppChrome.tsx")).toContain("unused={!signedIn && !used}");
    const store = read("lib/store.tsx");
    expect(store).toMatch(/useEffect\(\(\) => \{\s*if \(unused\) return;\s*let asked = 0;[^]*?refreshLibrary\(\)/);
    expect(store).toContain("if (left.current || unused) return;");
  });

  it("counts a saved plan as used", () => {
    const data = new Map<string, string>();
    const box = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    vi.stubGlobal("window", { localStorage: box, sessionStorage: box, location: { search: "", pathname: "/" } });
    vi.stubGlobal("localStorage", box);
    expect(usedHere()).toBe(false);
    localStorageAdapter.save({ state: createDemoState("2027-01-07"), sync: null });
    expect(usedHere()).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe("tab bar", () => {
  it("asks the server for two tabs at most, and loads the ones on this device ahead for free", () => {
    expect(tabsToWarm("/today", [])).toEqual(["/meals", "/groceries"]);
    const second = ["/today>/meals", "/today>/groceries"];
    expect(tabsToWarm("/today", second)).toEqual(["/meals", "/groceries", "/progress", "/settings"]);
    expect(tabsToWarm("/meals", second)).toEqual(["/groceries", "/today"]); // kept per screen
    expect(tabsToWarm("/terms", second)).toEqual([]);
  });

  it("starts over with a new release or damaged storage", () => {
    const store = (value: string) => ({ getItem: () => value });
    expect(readSavedSwitches("b1", store('{"build":"b1","switches":["/today>/meals"]}'))).toEqual(["/today>/meals"]);
    expect(readSavedSwitches("b2", store('{"build":"b1","switches":["/today>/meals"]}'))).toEqual([]);
    expect(readSavedSwitches("b1", store("{"))).toEqual([]);
  });

  it("loads the others from the first touch", () => {
    expect(read("components/layout/BottomNav.tsx")).not.toContain("prefetch={true}");
    expect(read("components/layout/WarmLink.tsx")).toContain("onTouchStart={reach}");
  });
});

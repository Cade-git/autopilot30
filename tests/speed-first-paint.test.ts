import { runInNewContext } from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ScreenSkeleton } from "@/components/layout/ScreenSkeleton";
import { ALLERGEN_REMINDER } from "@/components/legal/AllergenNote";
import { mealPhotoSrc } from "@/lib/data/meals";
import { addDays, toDateKey } from "@/lib/dates";
import { MEAL_HOURS, mealNow } from "@/lib/mealNow";
import { fetchAccess } from "@/lib/api";
import { LIBRARY_KEY, STORAGE_KEY } from "@/lib/config";
import { EARLY_SCRIPT, takeEarly } from "@/lib/ui/early";
import { OPENING_KEY, OPENING_SCRIPT } from "@/lib/ui/openingScript";
import { openingPhotos, saveOpening } from "@/lib/ui/openingPhoto";
import type { AppState } from "@/lib/types";
import { person } from "./foodState";

type Added = { tag: string; id?: string; textContent?: string; href?: string };

/** Runs the real head script against a pretend page. `at` is the phone's own clock. */
function open({ saved, at, path = "/today", search = "", session = {}, mine }: { saved: string | null; at: Date; path?: string; search?: string; session?: Record<string, string>; mine?: Promise<boolean> }): Added[] {
  const added: Added[] = [];
  class PhoneDate extends Date {
    constructor() {
      super(at.getTime());
    }
  }
  runInNewContext(OPENING_SCRIPT, {
    window: { __early: { mine } },
    location: { pathname: path, search },
    localStorage: { getItem: (key: string) => (key === OPENING_KEY ? saved : null) },
    sessionStorage: { getItem: (key: string) => session[key] ?? null },
    document: { createElement: (tag: string) => ({ tag }), head: { appendChild: (el: Added) => added.push(el) } },
    Date: PhoneDate,
    JSON,
    RegExp,
  });
  return added;
}
const at8 = (key: string) => new Date(`${key}T08:00:00`);
const photoIn = (added: Added[]) => added.find((el) => el.tag === "style")?.textContent?.match(/url\(([^)]+)\)/)?.[1];

function savedBy(state: AppState, today: string): string {
  let value = "";
  saveOpening(state, today, { setItem: (_key, v) => { value = v; } });
  return value;
}

describe("the photo Today opens on", () => {
  const today = toDateKey(new Date());
  const state = person() as AppState;
  const dayOf = (s: AppState, date: string) => s.plan.find((d) => d.date === date)!;
  const start = state.plan[0].date;

  it("is the first meal that is not eaten yet, on the phone's own date", () => {
    const photo = mealPhotoSrc(dayOf(state, start).meals[0].mealId);
    expect(photo).toBeTruthy();
    expect(photoIn(open({ saved: savedBy(state, start), at: at8(start) }))).toBe(photo);
    const first = { ...state, plan: state.plan.map((d) => (d.date === start ? { ...d, meals: d.meals.map((m, i) => ({ ...m, eaten: i === 0 })) } : d)) };
    expect(mealNow(dayOf(first, start), 8)?.slot).toBe(dayOf(state, start).meals[1].slot);
    expect(photoIn(open({ saved: savedBy(first, start), at: at8(start) }))).toBe(mealPhotoSrc(dayOf(state, start).meals[1].mealId));
  });

  it("is the one the app itself will show at every hour of the day, whatever has been eaten", () => {
    for (const eaten of [[], ["breakfast"], ["breakfast", "lunch"], ["dinner"], ["lunch", "snack", "dinner"]]) {
      const now = { ...state, plan: state.plan.map((d) => (d.date === start ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: eaten.includes(m.slot) })) } : d)) };
      for (let hour = 0; hour < 24; hour++) {
        const at = new Date(`${start}T${String(hour).padStart(2, "0")}:30:00`);
        expect(photoIn(open({ saved: savedBy(now, start), at })), `${eaten} at ${hour}`).toBe(mealPhotoSrc(mealNow(dayOf(now, start), hour)!.mealId));
      }
    }
    expect(OPENING_SCRIPT).toContain(`h>=${MEAL_HOURS.dinner}?m.e`);
    expect(OPENING_SCRIPT).toContain(`h>=${MEAL_HOURS.lunch}?m.l`);
  });

  it("shows no other meal's photo at an hour whose own meal is eaten out", () => {
    const out = { ...state, plan: state.plan.map((d) => (d.date === start ? { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, fastFoodOrderId: "estimate-medium" } : m)) } : d)) } as AppState;
    expect(photoIn(open({ saved: savedBy(out, start), at: at8(start) }))).toBeTruthy();
    expect(open({ saved: savedBy(out, start), at: new Date(`${start}T18:00:00`) })).toEqual([]);
  });

  it("is never yesterday's: after midnight it is the new day's, and after a week away nothing", () => {
    const saved = savedBy(state, start);
    const next = addDays(start, 1);
    expect(photoIn(open({ saved, at: at8(next) }))).toBe(mealPhotoSrc(dayOf(state, next).meals[0].mealId));
    expect(open({ saved, at: at8(addDays(start, 7)) })).toEqual([]);
    expect(open({ saved, at: at8(addDays(start, -1)) })).toEqual([]);
  });

  it("is left out when the day is done, when the meal was eaten out, and before there is a plan", () => {
    const all = { ...state, plan: state.plan.map((d) => (d.date === start ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: true })) } : d)) };
    expect(openingPhotos(all, start)[start]).toBeUndefined();
    const out = { ...state, plan: state.plan.map((d) => (d.date === start ? { ...d, meals: d.meals.map((m, i) => (i === 0 ? { ...m, fastFoodOrderId: "estimate-medium" } : m)) } : d)) } as AppState;
    expect(open({ saved: savedBy(out, start), at: at8(start) })).toEqual([]);
    expect(openingPhotos({ plan: [], profile: null, cycleStartDate: start }, today)).toEqual({});
  });

  it("asks for nothing on other pages, in the demo, or in a filming session", () => {
    const saved = savedBy(state, start);
    const at = at8(start);
    for (const path of ["/", "/progress", "/meals", "/privacy", "/signin"]) expect(open({ saved, at, path })).toEqual([]);
    expect(open({ saved, at, search: "?demo=1" })).toEqual([]);
    expect(open({ saved, at, search: "?film=1" })).toEqual([]);
    expect(open({ saved, at, session: { "autopilot30:demo": "1" } })).toEqual([]);
    expect(open({ saved, at, session: { "autopilot30:filming": "1" } })).toEqual([]);
  });

  it("only ever loads one of our own pictures, and damaged data changes nothing", () => {
    for (const p of ["https://example.com/a.webp", "//example.com/a.webp", "/meals/a.webp);}body{display:none", "/meals/../api/x.webp", "javascript:1", 5, null]) {
      expect(open({ saved: JSON.stringify({ days: { [start]: { p } } }), at: at8(start) })).toEqual([]);
    }
    for (const saved of [null, "", "{", "[]", "null", '"x"']) expect(open({ saved, at: at8(start) })).toEqual([]);
  });

  it("waits for the server to say that this is still that person's sign-in, and only fetches it until then", async () => {
    const day2 = addDays(start, 1);
    const saved = savedBy(state, start);
    for (const still of [true, false]) {
      let answer = (_: boolean) => {};
      const added = open({ saved, at: at8(day2), mine: new Promise<boolean>((done) => { answer = done; }) });
      expect(added.find((el) => el.tag === "link")?.href).toMatch(/^\/meals\//);
      expect(photoIn(added)).toBeUndefined();
      expect(added.find((el) => el.tag === "style")?.textContent).toContain("data-opening-pills"); // only room, nobody's data
      answer(still);
      await Promise.resolve();
      expect(!!photoIn(added)).toBe(still);
    }
  });

  it("keeps the room for the day pills from day 2 only", () => {
    const photos = openingPhotos(state, start);
    expect(photos[start].d).toBeUndefined();
    expect(photos[addDays(start, 1)].d).toBe(1);
  });
});

describe("the shape Progress opens in", () => {
  const state = person() as AppState;
  const start = state.plan[0].date;
  const weighed = { ...state, logs: { [start]: { date: start, stepsDone: false, weightKg: 83.25 } } } as AppState;
  const css = (s: AppState, extra = {}) => open({ saved: savedBy(s, start), at: at8(start), path: "/progress", ...extra }).map((el) => el.textContent).join("");

  it("is the one with a chart once there is a weigh-in, and never asks for a photo", () => {
    expect(css(state)).toBe("");
    expect(css(weighed)).toContain("div[data-outline-logged]{display:block}");
    expect(css(weighed)).not.toContain("url(");
    expect(css(weighed, { session: { "autopilot30:demo": "1" } })).toBe("");
  });

  it("keeps no weights in the note, only whether there is one", () => {
    expect(savedBy(weighed, start)).not.toContain("83");
    expect(Object.keys(JSON.parse(savedBy(weighed, start)) as object).sort()).toEqual(["days", "w"]);
  });
});

describe("what each tab shows before any script has run", () => {
  const html = (pathname: string) => renderToStaticMarkup(createElement(ScreenSkeleton, { pathname }));

  it("has the allergen reminder on Meals, word for word", () => {
    expect(html("/meals")).toContain(ALLERGEN_REMINDER);
  });

  it("has the water weight card on Progress", () => {
    expect(html("/progress")).toContain("water/sodium, not fat. Trust the 7-day line.");
  });

  it("has a place for the photo on Today, with nobody's meal in it", () => {
    expect(html("/today")).toContain("data-opening-photo");
    expect(html("/today")).not.toContain("/meals/");
  });
});

describe("what the page asks for before the app is there", () => {
  const ask = (path: string, stored: Record<string, string> = {}, search = "", session: Record<string, string> = {}, onLine = true) => {
    const urls: string[] = [];
    const window: { __early?: Record<string, unknown> } = {};
    runInNewContext(EARLY_SCRIPT, {
      window, navigator: { onLine }, location: { pathname: path, search }, fetch: (url: string) => (urls.push(url), Promise.reject(new Error("offline"))),
      localStorage: { getItem: (key: string) => stored[key] ?? null }, sessionStorage: { getItem: (key: string) => session[key] ?? null },
    });
    return urls;
  };
  const plan = { [STORAGE_KEY]: "{}" };
  const library = { [LIBRARY_KEY]: "{}" };

  it("asks for the meals and who is signed in from the first moment, on the five app pages only", () => {
    for (const path of ["/today", "/meals", "/groceries", "/progress", "/settings"]) expect(ask(path)).toEqual(["/api/library", "/api/access"]);
    for (const path of ["/", "/signin", "/onboarding", "/todayx", "/account"]) expect(ask(path)).toEqual([]);
    expect(ask("/today", library)).toEqual(["/api/access"]);
    expect(ask("/today", plan)).toEqual(["/api/library", "/api/access"]);
    expect(ask("/today", { ...plan, ...library })).toEqual(["/api/access"]);
    expect(ask("/today", { ...plan, ...library }, "", {}, false)).toEqual([]); // without a connection the copy opens at once
    expect(ask("/today", {}, "?demo=1")).toEqual([]);
    expect(ask("/today", {}, "", { "autopilot30:demo": "1" })).toEqual([]);
  });

  it("names the account whose copy is here, and says whether that is still who is signed in", async () => {
    const A = "11111111-1111-4111-8111-111111111111";
    const copy = JSON.stringify({ ...person(), sync: { user: A, rev: 3, saved: { "log:2027-01-01:weightKg": 80 } } });
    const early = async (stored: string, answer: () => Promise<unknown>) => {
      const window: { __early?: { device?: string; mine?: Promise<boolean> } } = {};
      const headers: unknown[] = [];
      runInNewContext(EARLY_SCRIPT, {
        window, navigator: { onLine: true }, location: { pathname: "/today", search: "" },
        fetch: (_: string, init?: { headers?: unknown }) => (headers.push(init?.headers), answer()),
        localStorage: { getItem: (key: string) => (key === STORAGE_KEY ? stored : "{}") }, sessionStorage: { getItem: () => null },
      });
      return { headers: { ...(headers[0] as object) }, device: window.__early?.device, mine: await window.__early?.mine };
    };
    const says = (user: string | null, status = 200) => async () => Response.json({ paid: true, user }, { status, headers: user ? { "X-User": user } : {} });
    expect(await early(copy, says(A))).toEqual({ headers: { "X-Device-User": A }, device: A, mine: true });
    expect((await early(copy, says(null))).mine).toBe(false);
    expect((await early(copy, says("somebody else"))).mine).toBe(false);
    // The server didn't say. The app asks once more, and the photo waits for that too.
    expect((await early(copy, says(null, 503))).mine).toBe(false);
    expect((await early(copy, async () => { throw new Error("no connection"); })).mine).toBe(false);
    // A quiz nobody has signed in with is not anybody's account.
    expect(await early(JSON.stringify({ ...person(), sync: null }), says(null))).toEqual({ headers: {}, device: "", mine: undefined });
  });

  it("never takes an answer that was asked about another account's copy", async () => {
    vi.stubGlobal("window", { __early: { device: "a", access: Promise.resolve({ ok: true } as Response) } });
    expect(await takeEarly("access", "b")).toBeNull();
    expect(await takeEarly("access")).toBeNull();
    expect(await takeEarly("access", "a")).toEqual({ ok: true });
    vi.unstubAllGlobals();
  });

  it("is asked for once more when it failed at once, but not when the server took long to fail", async () => {
    const asked = vi.fn(async () => Response.json({ paid: false, user: null }));
    vi.stubGlobal("fetch", asked);
    const now = vi.spyOn(performance, "now").mockReturnValue(100);
    const early = (after: number) => vi.stubGlobal("window", { __early: { device: "", access: Promise.resolve(null).then(() => (now.mockReturnValue(100 + after), null)) } });
    early(200);
    expect(await fetchAccess()).toMatchObject({ user: null });
    expect(asked).toHaveBeenCalledTimes(1);
    now.mockReturnValue(100);
    early(8_000);
    expect(await fetchAccess()).toBeNull();
    expect(asked).toHaveBeenCalledTimes(1);
    now.mockRestore();
    vi.unstubAllGlobals();
  });

  it("uses that answer once, and asks again when it failed or is old", async () => {
    const answer = (ok: boolean) => ({ ok }) as Response;
    const page = globalThis as unknown as { window?: { __early?: Record<string, Promise<Response | null>> } };
    const before = page.window;
    page.window = { __early: { access: Promise.resolve(answer(true)), library: Promise.resolve(answer(false)) } };
    try {
      expect(await takeEarly("access")).toEqual({ ok: true });
      expect(await takeEarly("access")).toBeNull();
      expect(await takeEarly("library")).toBeNull();
      page.window.__early = { access: Promise.resolve(null) };
      expect(await takeEarly("access")).toBeNull();
      page.window.__early = { access: Promise.resolve(answer(true)) };
      const late = vi.spyOn(performance, "now").mockReturnValue(60_000);
      expect(await takeEarly("access")).toBeNull();
      late.mockRestore();
    } finally {
      page.window = before;
    }
  });
});

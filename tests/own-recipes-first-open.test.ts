/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/today",
  useRouter: () => ({ replace: () => {}, push: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { STORAGE_KEY } from "@/lib/config";
import { normalizeCustomRecipes, type CustomRecipe } from "@/lib/logic/customRecipes";
import { getMeal } from "@/lib/plan";
import { AppProvider, useApp } from "@/lib/store";
import { toEntries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { person } from "./foodState";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const recipe = (id: string, title: string): CustomRecipe =>
  normalizeCustomRecipes([{
    id, title, slot: "dinner", servings: 4, prepMinutes: 30, calories: 520, proteinG: 40, carbs: 45, fat: 18, fiber: 9,
    ingredients: [{ name: "Ground beef", qty: 1, unit: "lb", aisle: "meat_deli" }], steps: ["Cook it."], portionMultiplier: 1, source: "manual",
    createdAt: "2026-12-20T00:00:00.000Z", updatedAt: "2026-12-20T00:00:00.000Z",
  }])[0];
const CHILI = recipe("cr-chili001", "Grandma's chili");
const SOUP = recipe("cr-soup0001", "My soup");
const STAND_IN = "Saved recipe";

/** What the account holds: with `own`, that recipe is every dinner. */
const planOf = (own?: string): AppState => {
  const made = person();
  return own ? { ...made, plan: made.plan.map((day) => ({ ...day, meals: day.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: own, originalMealId: own } : m)) })) } : made;
};
const access = (user: string) => Response.json({ paid: true, user, email: null, consented: true, currentConsent: true });
const after = async (ms: number, answer: () => Response) => {
  await new Promise((done) => setTimeout(done, ms));
  return answer();
};
const list = (...recipes: CustomRecipe[]) => Response.json({ recipes, planMode: null });
const down = () => Response.json({ error: "try_again" }, { status: 503 });

let app: ReturnType<typeof useApp>;
/** The first dinner, each time the app drew a plan. */
let drawn: string[] = [];
const see = (now: typeof app, dinner: string | null) => {
  app = now;
  if (dinner && drawn.at(-1) !== dinner) drawn.push(dinner);
};
function Probe({ seen }: { seen: typeof see }) {
  const now = useApp();
  const dinner = now.state?.plan[0]?.meals.find((m) => m.slot === "dinner");
  seen(now, dinner ? getMeal(dinner.mealId).name : null);
  return null;
}

let who = A;
/** Somebody another tab signs in as soon as this one has asked who is here. */
let afterCheck: string | null = null;
let accounts: Record<string, AppState> = {};
/** Every request in order, as "GET /api/recipes". */
let asked: string[] = [];
let uploaded: string[] = [];
let recipes: () => Promise<Response> = async () => list();
/** How long the server takes to give somebody their plan. */
let planTakes = (_user: string) => 0;
let root: Root;

const server = async (url: string, init?: RequestInit) => {
  const method = init?.method ?? "GET";
  asked.push(`${method} ${url}`);
  const body = (init?.body ? JSON.parse(String(init.body)) : {}) as { user: string; since: number; id: string };
  if (url.includes("/api/access")) {
    const answer = access(who);
    who = afterCheck ?? who;
    return answer;
  }
  if (url.includes("/api/sync") && planTakes(body.user)) await new Promise((done) => setTimeout(done, planTakes(body.user)));
  if (url.includes("/api/sync") && body.user !== who) return Response.json({ error: "other_account" }, { status: 409 });
  if (url.includes("/api/sync")) return Response.json({ rev: 1, entries: body.since === 0 ? toEntries(accounts[body.user]) : {} });
  if (url.endsWith("/api/recipes") && method === "GET") return recipes();
  if (url.endsWith("/api/recipes")) uploaded.push(body.id);
  if (url.endsWith("/api/plan")) return Response.json({ targets: accounts[who].targets, plan: accounts[who].plan });
  if (url.includes("/api/library")) return new Response(null, { status: 204 });
  return Response.json({});
};
const open = () => act(async () => root.render(createElement(AppProvider, null, createElement(Probe, { seen: see }))));
const flush = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const comeBack = async () => {
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  await flush(10);
};
const reads = () => asked.filter((line) => line === "GET /api/recipes").length;
const stored = () => window.localStorage.getItem(STORAGE_KEY) ?? "";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
  window.localStorage.clear();
  window.sessionStorage.clear();
  drawn = [];
  asked = [];
  uploaded = [];
  who = A;
  afterCheck = null;
  planTakes = () => 0;
  accounts = { [A]: planOf(CHILI.id), [B]: planOf() };
  vi.stubGlobal("fetch", vi.fn((url: string | URL | Request, init?: RequestInit) => server(String(url), init)));
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("somebody's own recipe on a phone that has never held their plan", () => {
  it("is drawn under its own name from the first frame, and asked for once, after the sign-in check", async () => {
    recipes = () => after(600, () => list(CHILI));
    await open();
    await flush(500);
    expect(drawn).toEqual([]);
    await flush(1_000);
    expect(drawn).toEqual([CHILI.title]);
    expect(app.state?.customRecipes.map((r) => r.id)).toEqual([CHILI.id]);
    expect(reads()).toBe(1);
    expect(asked.indexOf("GET /api/access")).toBeLessThan(asked.indexOf("GET /api/recipes"));
  });

  it("holds the plan back for about a second at most, and takes its name when a slow answer comes", async () => {
    recipes = () => after(6_000, () => list(CHILI));
    await open();
    await flush(1_300);
    expect(drawn).toEqual([STAND_IN]);
    await flush(6_000);
    expect(drawn).toEqual([STAND_IN, CHILI.title]);
    expect(reads()).toBe(1);
  });

  it("does not hold the plan back when the recipes can't be read, and asks once more", async () => {
    const answers = [down(), list(CHILI)];
    recipes = async () => answers.shift()!;
    await open();
    await flush(900);
    expect(drawn.at(-1)).toBe(CHILI.title);
    expect(reads()).toBe(2);
  });

  it("opens the plan at once when none of their own recipes is on it", async () => {
    accounts[A] = planOf();
    recipes = () => after(6_000, () => list(CHILI));
    await open();
    await flush(100);
    expect(drawn).toHaveLength(1);
    await flush(7_000);
    expect(app.state?.customRecipes.map((r) => r.id)).toEqual([CHILI.id]);
  });

  it("keeps and uploads a recipe saved here while the answer was on its way", async () => {
    recipes = () => after(600, () => list(CHILI));
    await open();
    await flush(200);
    await act(async () => void (await app.saveCustomRecipe(SOUP, { plan: false })));
    await flush(1_500);
    expect(app.state?.customRecipes.map((r) => r.id).sort()).toEqual([CHILI.id, SOUP.id]);
    expect(uploaded).toEqual([SOUP.id]);
    expect(app.state?.recipesUnsent).toEqual([]);
  });

  it("keeps a choice and a deletion made here after the account was asked", async () => {
    accounts[A] = planOf();
    const late = after(3_000, () => list(SOUP));
    let first = true;
    recipes = () => (first ? ((first = false), late) : Promise.resolve(Response.json({ recipes: [], planMode: "mix" })));
    await open();
    await flush(200);
    await act(async () => void (await app.saveCustomRecipe(SOUP, { plan: false })));
    await flush(200);
    await act(async () => void (await app.setRecipePlanMode("mix")));
    await act(async () => void (await app.deleteCustomRecipe(SOUP.id)));
    await flush(5_000);
    expect(app.state?.recipeDeletesUnsent).toEqual([]);
    expect(app.state?.recipePlanUnsent).toBe(false);
    expect(app.state?.recipePlanMode).toBe("mix");
    expect(app.state?.customRecipes).toEqual([]);
  });
});

describe("an answer about somebody who is no longer here", () => {
  it("gives the next person nothing of it when the account changes during the wait", async () => {
    recipes = () => (who === A ? after(600, () => list(CHILI)) : Promise.resolve(list(SOUP)));
    await open();
    await flush(200);
    who = B;
    await comeBack();
    await flush(3_000);
    expect(drawn).toHaveLength(1);
    expect(drawn).not.toContain(CHILI.title);
    expect(app.state?.customRecipes.map((r) => r.id)).toEqual([SOUP.id]);
    expect(stored()).toContain(`"user":"${B}"`);
    expect(stored()).not.toContain(CHILI.id);
  });

  it("gives them nothing of it when the plan itself is still on its way", async () => {
    planTakes = (user) => (user === A ? 600 : 0);
    recipes = async () => (who === A ? list(CHILI) : list(SOUP));
    await open();
    await flush(200);
    who = B;
    await comeBack();
    await flush(3_000);
    expect(drawn).toHaveLength(1);
    expect(app.state?.customRecipes.map((r) => r.id)).toEqual([SOUP.id]);
    expect(stored()).toContain(`"user":"${B}"`);
    expect(stored()).not.toContain(CHILI.id);
  });

  it("gives them nothing of it when the plan was open already and only the recipes were late", async () => {
    const mine = planOf();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...mine, sync: { user: A, rev: 1, saved: toEntries(mine) } }));
    recipes = () => (who === A ? after(3_000, () => list(CHILI)) : Promise.resolve(list(SOUP)));
    await open();
    await flush(1_000);
    who = B;
    await comeBack();
    await flush(5_000);
    expect(app.state?.customRecipes.map((r) => r.id)).toEqual([SOUP.id]);
    expect(stored()).not.toContain(CHILI.id);
  });

  it.each([["has never held a plan", false], ["holds the first person's plan", true]])("takes in nothing of, and sends nothing to, somebody another tab signs in right after the check, on a phone that %s", async (_name, held) => {
    const mine = { ...planOf(), customRecipes: [CHILI], recipesUnsent: [CHILI.id] };
    if (held) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...mine, sync: { user: A, rev: 1, saved: toEntries(mine) } }));
    afterCheck = B;
    recipes = async () => list(who === A ? CHILI : SOUP);
    await open();
    await flush(3_000);
    expect(app.state?.customRecipes.map((r) => r.id)).toEqual(held ? [CHILI.id] : []);
    expect(uploaded).toEqual([]);
    expect(stored()).not.toContain(SOUP.id);
  });

  it("leaves nothing behind after a sign-out during the wait", async () => {
    recipes = () => after(600, () => list(CHILI));
    await open();
    await flush(200);
    await act(async () => void (await app.signOut(true)));
    await flush(3_000);
    expect(drawn).toEqual([]);
    expect(stored()).toBe("");
  });
});

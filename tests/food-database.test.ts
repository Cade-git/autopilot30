import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));
const push = vi.hoisted(() => ({ send: vi.fn(async (_sub: { endpoint: string }, _body: string, _options: object) => {}) }));
vi.mock("web-push", () => ({ sendNotification: push.send, setVapidDetails: () => {} }));

import { GET as access } from "@/app/api/access/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as cron } from "@/app/api/cron/notifications/route";
import { GET as libraryRoute } from "@/app/api/library/route";
import { POST as savePrefs } from "@/app/api/push/preferences/route";
import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { POST as sync } from "@/app/api/sync/route";
import { FAST_FOOD, libraryMeal, MEALS } from "@/lib/data/library";
import { mealPhotoSrc } from "@/lib/data/meals";
import { addDays, parseDateKey } from "@/lib/dates";
import { shelfLife } from "@/lib/freshness";
import { weekIndexFor } from "@/lib/groceries";
import { mealFoods } from "@/lib/logic/inventory";
import { foodAmount } from "@/lib/logic/storeFoods";
import { generatePlan, getMeal } from "@/lib/plan";
import { nextShopWeek } from "@/lib/planView";
import { bundledLibrary, forgetLibrary, loadLibrary } from "@/lib/server/library";
import { SESSION_COOKIE } from "@/lib/server/supabase";
import { tonightKitchen } from "@/lib/smartReminder";
import { fromEntries, toEntries, type Entries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { person, START } from "./foodState";

const post = (path: string, body: unknown = {}) => new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", "x-ip": "203.0.113.1" } });
const get = (path: string, headers: Record<string, string> = {}) => new Request(`http://site.test${path}`, { headers: { host: "site.test", "x-ip": "203.0.113.1", ...headers } });
let supabase: FakeSupabase;
let n = 0;
const join = async () => {
  jar = new Map();
  expect((await signup(post("/x", { ...AGREED, email: `cook${++n}@example.com`, password: "long enough" }))).status).toBe(200);
  const { user } = (await (await access(get("/api/access"))).json()) as { user: string };
  const text = [...jar].filter(([k]) => k === SESSION_COOKIE || /\.\d+$/.test(k)).sort().map(([, v]) => v).join("").replace("base64-", "");
  return { user, token: (JSON.parse(Buffer.from(text, "base64url").toString()) as { access_token: string }).access_token };
};
const save = async (user: string, changes: Entries, app: "new" | "old" = "new") => {
  const res = await sync(post("/api/sync", { ...(app === "new" ? { v: 2 } : {}), user, since: 0, changes }));
  expect(res.status).toBe(200);
  return (await res.json()) as { rev: number; entries: Entries; held?: string[] };
};
const migration = (name: string) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  await supabase.clear();
  forgetLibrary();
  push.send.mockClear();
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => supabase.fetch(url, init)));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
    SITE_URL: "https://real.example", CLIENT_IP_HEADER: "x-ip", NEXT_PUBLIC_PAYWALL_ENABLED: "false",
    VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private", CRON_SECRET: "cron-test",
  })) vi.stubEnv(k, v);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the library tables", () => {
  it("hold all 255 meals and 90 orders, and can be applied twice", async () => {
    const count = async (table: string) => Number((await supabase.pg.query<{ c: string }>(`select count(*) c from public.${table}`)).rows[0].c);
    for (const name of ["110_meal_library.sql", "111_food_state.sql", "112_use_soon_reminder.sql", "114_vegetarian_meals.sql", "117_dairy_free_meals.sql", "118_daily_habit.sql"]) await supabase.pg.exec(migration(name));
    expect([await count("meals"), await count("fast_food_orders")]).toEqual([255, 90]);
  });
  it("can be read by everybody and changed by nobody", async () => {
    const { token } = await join();
    for (const who of [token, null]) {
      expect(await supabase.as(who, "select id from public.meals limit 3")).toHaveLength(3);
      for (const sql of ["update public.meals set name = 'x'", "delete from public.fast_food_orders", "insert into public.meals select * from public.meals limit 1"]) {
        await expect(supabase.as(who, sql), sql).rejects.toThrow(/permission denied/);
      }
    }
  });
  it("serve the same library the app ships with, answer 204 when nothing changed, and grow without a release", async () => {
    const res = await libraryRoute(get("/api/library"));
    const library = (await res.json()) as { version: string; meals: { id: string }[]; fastFood: unknown[] };
    expect(library.meals).toEqual(JSON.parse(JSON.stringify(MEALS)));
    expect(library.fastFood).toEqual(JSON.parse(JSON.stringify(FAST_FOOD)));
    expect((await libraryRoute(get(`/api/library?v=${encodeURIComponent(library.version)}`))).status).toBe(204);
    await supabase.pg.exec("insert into public.meals (id, name, slot, protein, prep_minutes, calories, protein_g, carbs_g, fat_g, fiber_g, ingredients, steps) values ('new-dish', 'New Dish', 'dinner', 'beef', 20, 500, 40, 40, 20, 5, '[{\"name\":\"Rice\",\"qty\":1,\"unit\":\"cup\",\"aisle\":\"pantry_frozen\"}]', '[\"Cook.\"]')");
    try {
      forgetLibrary();
      expect((await loadLibrary()).meals.some((m) => m.id === "new-dish")).toBe(true);
    } finally {
      await supabase.pg.exec("delete from public.meals where id = 'new-dish'");
      forgetLibrary();
      await loadLibrary();
    }
  });
  it("know how many servings a recipe makes before and after migration 113, which can be applied twice", async () => {
    const servings = async () => { forgetLibrary(); return (await loadLibrary()).meals.map((m) => m.recipeServings); };
    const before = await servings();
    expect(new Set(before)).toEqual(new Set([1, 2, 4, 6, 8, 12]));
    for (let i = 0; i < 2; i++) await supabase.pg.exec(migration("113_meal_servings.sql"));
    expect(await servings()).toEqual(before);
    await supabase.pg.exec("update public.meals set recipe_servings = 10 where id = 'el001'");
    expect((await servings())[0]).toBe(10);
    await supabase.pg.exec(migration("113_meal_servings.sql"));
    expect(await servings()).toEqual(before);
  });
  it("fall back on the copy we ship when the database can't answer", async () => {
    supabase.down = true;
    const library = await loadLibrary();
    expect(library.meals).toHaveLength(255);
  });
  it("keep today's meals until migrations 114 and 117 run, which then add the rest and leaves edited rows alone", async () => {
    const rows = "id between 'el225' and 'el255'";
    await supabase.pg.exec(`delete from public.meals where ${rows}`);
    try {
      const before = await loadLibrary();
      expect(before.meals.map((m) => m.id)).toEqual(bundledLibrary().meals.slice(0, 224).map((m) => m.id));
      expect(mealPhotoSrc("el225")).toBe("/meals/thumbs/el225.webp");
      const plan = generatePlan({ dietPreference: "vegetarian", mealsPerDay: 3, startDate: START });
      expect(plan).toHaveLength(30);
      expect(plan.flatMap((d) => d.meals).every((m) => before.meals.some((meal) => meal.id === m.mealId))).toBe(true);
      // A plan made on a server that already had the new meals still opens.
      expect(getMeal("el230").calories).toBeGreaterThan(0);

      await supabase.pg.exec(migration("114_vegetarian_meals.sql"));
      forgetLibrary();
      expect((await loadLibrary()).meals).toHaveLength(238);
      await supabase.pg.exec(migration("117_dairy_free_meals.sql"));
      forgetLibrary();
      expect((await loadLibrary()).meals).toEqual(bundledLibrary().meals);
      await supabase.pg.exec("update public.meals set name = 'Edited' where id = 'el230'");
      await supabase.pg.exec(migration("114_vegetarian_meals.sql"));
      forgetLibrary();
      expect((await loadLibrary()).meals.find((m) => m.id === "el230")!.name).toBe("Edited");
    } finally {
      await supabase.pg.exec(`delete from public.meals where ${rows}`);
      await supabase.pg.exec(migration("114_vegetarian_meals.sql"));
      await supabase.pg.exec(migration("117_dairy_free_meals.sql"));
      forgetLibrary();
      await loadLibrary();
    }
  });
});

/** Somebody with chicken at home that their plan doesn't use, and dry goods to cook it with. */
const cook = (): AppState => {
  const s = person({ style: "beef_lover" });
  const thigh = "Boneless skinless chicken thigh";
  const item = (name: string, aisle: "meat_deli" | "pantry_frozen" | "produce" | "dairy_eggs") => {
    const food = foodAmount({ name, qty: 2000, unit: "g", aisle });
    return [food.key, { name: food.name, aisle, qty: food.qty, unit: food.unit, boughtOn: START }] as const;
  };
  const uses = (id: string) => MEALS.find((m) => m.id === id)?.ingredients.some((i) => i.name === thigh);
  const beef = MEALS.find((m) => m.slot === "dinner" && m.protein === "beef")!.id;
  return {
    ...s,
    plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => (uses(m.mealId) ? { ...m, mealId: beef, originalMealId: beef } : m)) })),
    stock: Object.fromEntries([...MEALS.flatMap((m) => m.ingredients).filter((i) => i.name !== thigh && !shelfLife(i.name, i.aisle)).map((i) => item(i.name, i.aisle)), item(thigh, "meat_deli")]),
  };
};

describe("syncing food", () => {
  it("carries the eating style, quick meals, portions and the kitchen to a second device", async () => {
    const { user } = await join();
    const mine = cook();
    mine.profile = { ...mine.profile!, quickMeals: true };
    mine.plan[0].meals[1] = { ...mine.plan[0].meals[1], portion: 1.25 };
    await save(user, toEntries(mine));
    const other = await save(user, {});
    const there = fromEntries(other.entries, { ...person(), planId: "", profile: null, targets: null, plan: [], stock: {} } as unknown as AppState);
    expect(there.profile).toMatchObject({ dietPreference: "beef_lover", quickMeals: true });
    expect(there.stock).toEqual(mine.stock);
    expect(there.plan[0].meals.find((m) => m.slot === mine.plan[0].meals[1].slot)!.portion).toBe(1.25);
  });
  it("shows older apps nothing they don't know", async () => {
    const { user } = await join();
    await save(user, toEntries(cook()));
    const { entries } = await save(user, {}, "old");
    expect(Object.keys(entries).filter((key) => /^(stock|portion):|^(eatingStyle|quickMeals)$/.test(key))).toEqual([]);
    expect((entries.core as { profile: { dietPreference: string } }).profile.dietPreference).toBe("standard");
  });
  it("saves everything else before migration 111 is applied, and says what it is holding", async () => {
    const { user } = await join();
    await supabase.pg.exec("alter function public.sync_my_data_v2(bigint, jsonb, jsonb) rename to not_yet");
    try {
      const answer = await save(user, toEntries(cook()));
      expect(answer.held).toContain("eatingStyle");
      expect(answer.held!.some((key) => key.startsWith("stock:"))).toBe(true);
      expect((await save(user, {}, "old")).entries.core).toBeTruthy();
    } finally {
      await supabase.pg.exec("alter function public.not_yet(bigint, jsonb, jsonb) rename to sync_my_data_v2");
    }
  });
  it("is private to each person and goes with the account", async () => {
    const other = await join();
    await save(other.user, toEntries(cook()));
    const me = await join();
    await save(me.user, { eatingStyle: "chicken_lover" });
    expect(await supabase.as(me.token, "select distinct user_id from public.food_state")).toEqual([{ user_id: me.user }]);
    expect(await supabase.as(me.token, "update public.food_state set value = '1' where user_id = $1 returning 1", [other.user])).toHaveLength(0);
    await expect(supabase.as(me.token, "insert into public.food_state (user_id, key, value) values ($1, 'quickMeals', 'true')", [other.user])).rejects.toThrow(/row-level security/);
    await expect(supabase.as(null, "select * from public.food_state")).rejects.toThrow(/permission denied/);
    await expect(supabase.as(me.token, "select public.push_kitchen($1)", [other.user])).rejects.toThrow(/permission denied/);
    await supabase.pg.query("delete from auth.users where id = $1", [other.user]);
    expect((await supabase.pg.query("select 1 from public.food_state where user_id = $1", [other.user])).rows).toHaveLength(0);
  });
  it("keeps the days followed in earlier months, and holds them until migration 118 runs", async () => {
    const { user } = await join();
    const old = "alter table public.food_state drop constraint food_state_key_check, add constraint food_state_key_check check (key ~ '^(stock:.{1,80}|portion:.{1,80}|eatingStyle|quickMeals)$')";
    await supabase.pg.exec(old);
    const first = await save(user, { followedBefore: 21, quickMeals: true, foodLikes: ["chicken"] });
    expect(first.held).toEqual(["followedBefore"]);
    expect(first.entries).toMatchObject({ quickMeals: true, foodLikes: ["chicken"] });
    await supabase.pg.exec(migration("118_daily_habit.sql"));
    const second = await save(user, { followedBefore: 21 });
    expect(second.held).toBeUndefined();
    expect(fromEntries(second.entries, person()).followedBefore).toBe(21);
    expect((await sync(post("/api/sync", { v: 2, user, since: 0, changes: { followedBefore: -1 } }))).status).toBe(400);
  });
  it("refuses made-up food", async () => {
    const { user } = await join();
    for (const changes of [{ "stock:rice": { qty: "lots" } }, { eatingStyle: "carnivore" }, { "portion:p:1:lunch": 900 }]) {
      expect((await sync(post("/api/sync", { v: 2, user, since: 0, changes }))).status, JSON.stringify(changes)).toBe(400);
    }
  });
});

describe("reminders that know the day", () => {
  const run = async () => cron(get("/api/cron/notifications", { authorization: "Bearer cron-test" }));
  const at = (time: string) => vi.setSystemTime(new Date(`${time}:00Z`));
  const setUp = async (state: AppState | null, prefs: object = { mealReminders: true, tonightDinner: false }) => {
    const { user } = await join();
    if (state) await save(user, toEntries(state));
    expect((await subscribe(post("/x", { endpoint: `https://fcm.googleapis.com/${n}`, keys: { p256dh: "k", auth: "a" } }))).status).toBe(200);
    expect((await savePrefs(post("/x", { enabled: true, timezone: "UTC", useSoon: false, weekReady: false, ...prefs }))).status).toBe(200);
  };
  const said = () => push.send.mock.calls.map(([, body]) => JSON.parse(body) as { title: string; body: string; url: string });
  const meal = (s: AppState, day: number, slot: string) => libraryMeal(s.plan[day - 1].meals.find((m) => m.slot === slot)!.mealId)!;
  const eat = (s: AppState, slots: string[], log = {}): AppState => ({
    ...s,
    plan: s.plan.map((d) => (d.date === START ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: slots.includes(m.slot) })) } : d)),
    logs: { [START]: { date: START, stepsDone: false, ...log } },
  });
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });

  it("names the meals of the day", async () => {
    const s = person();
    await setUp(s, { morningSummary: true, mealReminders: true, tonightDinner: false });
    at(`${START}T07:31`);
    await run();
    expect(said()[0].body).toBe(`Today: ${meal(s, 1, "breakfast").name}, ${meal(s, 1, "lunch").name} and ${meal(s, 1, "dinner").name}.`);
    at(`${START}T12:31`);
    await run();
    expect(said()).toHaveLength(1); // one a day

    push.send.mockClear();
    await supabase.clear();
    await setUp(s);
    at(`${START}T12:31`);
    await run();
    expect(said()[0]).toMatchObject({ title: "Lunch reminder", url: "/today" });
    expect(said()[0].body.startsWith(`Lunch is ${meal(s, 1, "lunch").name}.`)).toBe(true);
  });
  it("skips a meal that is eaten and the evening of a finished day", async () => {
    await setUp(eat(person(), ["lunch"]), { eveningNudge: true, mealReminders: false, tonightDinner: true, tonightTime: "18:30" });
    at(`${START}T12:31`);
    await run();
    expect(said()).toEqual([]);
    at(`${START}T18:31`);
    await run();
    expect(said()).toHaveLength(1);
    at(`${START}T20:01`);
    await run();
    expect(said()).toHaveLength(1);

    push.send.mockClear();
    await supabase.clear();
    await setUp(eat(person(), ["breakfast", "lunch", "dinner", "snack"], { stepsDone: true }), { eveningNudge: true, tonightDinner: true, tonightTime: "18:30" });
    for (const time of ["12:31", "18:31", "20:01"]) { at(`${START}T${time}`); await run(); }
    expect(said()).toEqual([]);
  });
  it("says the swapped meal and stays general without a plan", async () => {
    const s = person();
    const other = s.plan[9].meals.find((m) => m.slot === "lunch")!.mealId;
    await setUp({ ...s, plan: s.plan.map((d) => (d.date === START ? { ...d, meals: d.meals.map((m) => (m.slot === "lunch" ? { ...m, mealId: other, swapCount: 1 } : m)) } : d)) });
    await setUp(null);
    at(`${START}T12:31`);
    await run();
    expect(said().map((m) => m.body.split(".")[0]).sort()).toEqual([`Lunch is ${libraryMeal(other)!.name}`, "Your planned lunch is waiting on Today"].sort());
  });
  it("still goes out in general words when the day can't be read", async () => {
    await setUp(person());
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    supabase.before = (_method, path) => { if (path.endsWith("/daily_logs")) throw new TypeError("down"); };
    at(`${START}T12:31`);
    await run();
    expect(said()[0].body).toBe("Your planned lunch is waiting on Today.");
    quiet.mockRestore();
  });
});

describe("the food reminder", () => {
  const run = async () => cron(get("/api/cron/notifications", { authorization: "Bearer cron-test" }));
  const setUp = async (state: AppState, prefs: object = {}) => {
    const { user } = await join();
    await save(user, toEntries(state));
    expect((await subscribe(post("/x", { endpoint: `https://fcm.googleapis.com/${n}`, keys: { p256dh: "k", auth: "a" } }))).status).toBe(200);
    expect((await savePrefs(post("/x", { enabled: true, timezone: "America/New_York", mealReminders: false, morningSummary: false, afternoonCheckin: false, eveningNudge: false, weekReady: false, tonightDinner: false, ...prefs }))).status).toBe(200);
    return user;
  };
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-01-05T21:05:00Z")); }); // Tuesday 4:05 pm in New York
  const said = () => push.send.mock.calls.map(([, body]) => body);

  it("goes out once a day, with the real food and a meal", async () => {
    await setUp(cook());
    expect((await run()).status).toBe(200);
    expect(said()).toHaveLength(1);
    expect(said()[0]).toMatch(/chicken thigh.* you bought Monday may need using soon/i);
    await run();
    vi.setSystemTime(new Date("2027-01-05T21:25:00Z"));
    await run();
    expect(said()).toHaveLength(1);
  });
  it("stays quiet when it is switched off, when the food was used, and with nothing at home", async () => {
    await setUp(cook(), { useSoon: false });
    const used = cook();
    await setUp({ ...used, stock: Object.fromEntries(Object.entries(used.stock!).map(([key, item]) => [key, /thigh/i.test(item.name) ? { ...item, qty: 0 } : item])) });
    await setUp({ ...cook(), stock: {} });
    await run();
    expect(said()).toEqual([]);
  });
  it("saves the other choices before migration 112 is applied", async () => {
    await join();
    const real = supabase.fetch.bind(supabase);
    let refused = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const text = String((init?.body as string | undefined) ?? "");
      if (String(url).includes("notification_preferences") && text.includes("use_soon")) {
        refused += 1;
        return Response.json({ code: "PGRST204", message: "Could not find the 'use_soon' column", details: null, hint: null }, { status: 400 });
      }
      return real(url, init);
    }));
    const saved = await savePrefs(post("/x", { enabled: true, timezone: "America/New_York", lunchTime: "12:07" }));
    expect(saved.status).toBe(200);
    // The app keeps these on the device and sends them again.
    expect((await saved.json()).held).toEqual(expect.arrayContaining(["tonightTime", "weekReadyDay", "pausedUntil", "quietStart", "useSoon"]));
    expect(refused).toBe(2); // once with everything, once without the columns of 118
  });
  it("tells what is for dinner, what is still missing and what to thaw, once", async () => {
    const s = cook();
    const user = await setUp(s, { tonightDinner: true });
    const day = s.plan.find((d) => d.date === "2027-01-05")!;
    const dinner = libraryMeal(day.meals.find((m) => m.slot === "dinner")!.mealId)!;
    await run(); // 4:05 pm
    expect(said()).toEqual([]);
    vi.setSystemTime(new Date("2027-01-05T22:01:00Z"));
    await Promise.all([run(), run()]);
    await run();
    expect(said()).toHaveLength(1);
    expect(JSON.parse(said()[0])).toMatchObject({ title: "Tonight's dinner", url: "/today" });
    expect(JSON.parse(said()[0]).body).toContain(`Tonight: ${dinner.name}`);
    const kitchen = tonightKitchen(s, "2027-01-05", false)!;
    expect(kitchen.missing.length).toBeGreaterThan(0);
    // With all of it at home, it says so.
    const foods = mealFoods(dinner, 4).map((f) => [f.key, { name: f.name, aisle: f.aisle, unit: f.unit, qty: f.qty, boughtOn: "2027-01-05" }] as const);
    expect(tonightKitchen({ ...s, stock: Object.fromEntries(foods) }, "2027-01-05", false)?.missing).toEqual([]);
    // A second one on the same day is refused by the database, whatever asks for it. The weekly one comes on top, once in seven days.
    const claim = async (slot: string) => (await supabase.pg.query<{ ok: boolean }>("select public.claim_push($1, $2, '2027-01-05') ok", [user, slot])).rows[0].ok;
    expect([await claim("morning_summary"), await claim("tonight_dinner"), await claim("week_ready")]).toEqual([false, false, true]);
    const week = async (date: string) => (await supabase.pg.query<{ ok: boolean }>("select public.claim_push($1, 'week_ready', $2) ok", [user, date])).rows[0].ok;
    expect([await week("2027-01-08"), await week("2027-01-12")]).toEqual([false, true]);
  });
  it("sends the week ahead on Sunday evening, with the swaps and the right grocery list", async () => {
    const s = person();
    const sunday = s.plan.map((d) => d.date).find((date) => parseDateKey(date).getDay() === 0)!;
    const i = s.plan.findIndex((d) => d.date === sunday);
    const next = s.plan[i + 1];
    const other = s.plan.flatMap((d) => d.meals).find((m) => m.slot === "dinner" && m.mealId !== next.meals.find((x) => x.slot === "dinner")!.mealId)!.mealId;
    await setUp({ ...s, plan: s.plan.map((d) => (d === next ? { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: other, swapCount: 1 } : m)) } : d)) }, { weekReady: true });
    vi.setSystemTime(new Date(`${sunday}T23:02:00Z`)); // 6:02 pm in New York
    await run();
    expect(said()).toHaveLength(1);
    const { title, body, url, actions } = JSON.parse(said()[0]);
    expect({ title, url }).toEqual({ title: "Your week is ready", url: "/today?week=1" });
    expect(body.startsWith(`Mon ${libraryMeal(other)!.name}, Tue `)).toBe(true);
    expect(actions[1].url).toBe(`/groceries?week=${(nextShopWeek(i + 1) ?? weekIndexFor(i + 2)) + 1}`);
  });
  it("says once a month is over that the next one is waiting, and stops after a week", async () => {
    const s = person();
    await setUp(s, { weekReady: true });
    const sundays = Array.from({ length: 5 }, (_, i) => addDays(s.plan[29].date, i * 7)).map((date) => addDays(date, (7 - parseDateKey(date).getDay()) % 7));
    for (const date of sundays) { vi.setSystemTime(new Date(`${date}T23:02:00Z`)); await run(); }
    expect(said().map((body) => JSON.parse(body).title)).toEqual(["Your next month is ready"]);
  });
});

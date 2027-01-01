import { readdirSync, readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

import { GET as access } from "@/app/api/access/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signout } from "@/app/api/auth/signout/route";
import { DELETE as forgetDevice, POST as subscribe } from "@/app/api/push/subscribe/route";
import { POST as review } from "@/app/api/reviews/route";
import { LIST_MEMORY_KEY, STORAGE_KEY } from "@/lib/config";
import { WEEK_CARD_KEY } from "@/lib/ui/weekCard";
import { OPENING_KEY } from "@/lib/ui/openingScript";
import { hideUntilKnown, ownerKnown, waitingForOwner, claimDevice, clearPersonalKeys, deviceOwner, hasKeptCopies, KEPT_PREFIX, DEVICE_KEYS, releaseDevice } from "@/lib/deviceOwner";
import { loadedBuildFiles } from "@/lib/loadedFiles";
import { SHARE_REF_STORAGE_KEY } from "@/lib/sharePlan";
import { FOOD_PREF_PLAN_PENDING_KEY } from "@/lib/logic/foodPrefPlan";
import { PUSH_ASKED_KEY, PUSH_HELD_KEY, PUSH_PREFS_STORAGE_KEY } from "@/lib/logic/pushSchedule";
import { hasPendingQuiz } from "@/lib/onboardingGate";
import { handOverDevice } from "@/lib/signedInHere";
import { stopRemindersHere, thisDeviceEndpoint } from "@/lib/pushDevice";
import { REMINDERS_ASKED_KEY, REMINDERS_WANTED_KEY } from "@/lib/pwa";
import { hasUnsentRecipes, recipeToDelete, recipeToSend, sendUnsentRecipes, settleRecipes, type Sent } from "@/lib/recipeOutbox";
import { paywallEnforced } from "@/lib/server/paywall";
import { cookiesToForward, forgetRenewals, isPublicFile, renewOnce, signInIsOver } from "@/lib/server/renewOnce";
import { SESSION_COOKIE } from "@/lib/server/supabase";
import { emptyState } from "@/lib/state";
import { hydrateState } from "@/lib/stateHydrate";
import { readSaved, UNREADABLE_KEY } from "@/lib/storage/localStorageAdapter";
import { isAppState } from "@/lib/storage/validate";
import { fromEntries, toEntries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { createSameSpotGuard, SAME_SPOT_MS } from "@/lib/ui/sameSpotGuard";
import { proxy } from "@/proxy";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

/** A phone's storage. */
function box(start: Record<string, string> = {}) {
  const items = new Map(Object.entries(start));
  return {
    items,
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
    key: (i: number) => [...items.keys()][i] ?? null,
    get length() {
      return items.size;
    },
  };
}

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
/** What the app writes to the phone for a signed-in person. `unsaved`: a weigh-in their account doesn't have yet. */
function copyOf(user: string, unsaved: boolean): string {
  const synced = emptyState();
  const state: AppState = unsaved ? { ...synced, logs: { "2026-12-30": { stepsDone: false, weightKg: 81.6 } } as unknown as AppState["logs"] } : synced;
  return JSON.stringify({ ...state, sync: { user, rev: 4, saved: toEntries(synced) } });
}

/** What the other modules keep on the phone for one person. */
const THEIRS = [
  FOOD_PREF_PLAN_PENDING_KEY, OPENING_KEY, PUSH_ASKED_KEY, PUSH_HELD_KEY, PUSH_PREFS_STORAGE_KEY, REMINDERS_ASKED_KEY, REMINDERS_WANTED_KEY, UNREADABLE_KEY, WEEK_CARD_KEY,
  SHARE_REF_STORAGE_KEY, "easylean:saved-tabs", "easylean:meals-view", "easylean:plan-reveal-quiz", "easylean:plan-reveal-seen:x", "autopilot30:hide_link_offer", "easylean:insights", "easylean:steps",
];

describe("a shared phone never hands one person's data to the next", () => {
  it("takes the first person's copy out of view the moment somebody else signs in", () => {
    const phone = box({ [STORAGE_KEY]: copyOf(A, true), ...Object.fromEntries(THEIRS.map((k) => [k, "1"])) });
    expect(claimDevice(B, phone)).toBe("fresh");
    // Nothing is left where the app looks for its data, so nothing of A can be shown, merged or uploaded for B.
    expect(phone.getItem(STORAGE_KEY)).toBeNull();
    expect(deviceOwner(phone)).toBeNull();
    expect(hasPendingQuiz(phone)).toBe(false);
    for (const key of THEIRS) expect(phone.getItem(key)).toBeNull();
  });

  it("keeps an account's plan and its photo off the screen from the Google button until the server has answered", () => {
    const visit = (saved: Record<string, string>) => {
      vi.stubGlobal("window", { localStorage: box(saved), sessionStorage: box({}) });
      hideUntilKnown();
      // A reload while the answer is still on its way waits again.
      const seen = [waitingForOwner(), waitingForOwner(), window.localStorage.getItem(OPENING_KEY)];
      ownerKnown();
      seen.push(waitingForOwner());
      vi.unstubAllGlobals();
      return seen;
    };
    expect(visit({ [STORAGE_KEY]: copyOf(A, false), [OPENING_KEY]: "their photo" })).toEqual([true, true, null, false]);
    // A quiz nobody has signed in with yet is this person's own: it opens at once.
    expect(visit({ [STORAGE_KEY]: JSON.stringify(emptyState()), [OPENING_KEY]: "own" })).toEqual([false, false, "own", false]);
  });

  it("starts the grocery list from the top for the next person, with nothing hidden", () => {
    const session = box({ [LIST_MEMORY_KEY]: "their week, with checked food hidden" });
    vi.stubGlobal("window", { localStorage: box({ [STORAGE_KEY]: copyOf(A, false) }), sessionStorage: session });
    claimDevice(B);
    expect(session.getItem(LIST_MEMORY_KEY)).toBeNull();
    vi.unstubAllGlobals();
  });

  describe("on the page where somebody else signs in", () => {
    /** The page still has A in memory, and saves that once more as it closes, unless it was told to stop. */
    async function signIn(who: string | null, saved: Record<string, string>) {
      const phone = box(saved);
      const inMemory = saved[STORAGE_KEY];
      vi.stubGlobal("window", { localStorage: phone, sessionStorage: box({}) });
      vi.stubGlobal("fetch", async () => Response.json({ paid: true, user: who, email: null }));
      let saving = true;
      await handOverDevice(() => { saving = false; });
      if (saving && inMemory) phone.setItem(STORAGE_KEY, inMemory);
      const waits = waitingForOwner();
      vi.unstubAllGlobals();
      return { phone, saving, waits };
    }

    it("never writes the first person's plan back over the second's", async () => {
      const { phone, saving } = await signIn(B, { [STORAGE_KEY]: copyOf(A, false) });
      expect(saving).toBe(false);
      expect(deviceOwner(phone)).toBeNull();
    });

    it("gives the second person back what they had not saved, also after the first signed out properly", async () => {
      const kept = box({ [STORAGE_KEY]: copyOf(B, true) });
      claimDevice(A, kept);
      const parked = Object.fromEntries(kept.items);
      for (const now of [{ ...parked, [STORAGE_KEY]: copyOf(A, false) }, parked]) {
        const { phone } = await signIn(B, now);
        expect(readSaved(phone.getItem(STORAGE_KEY)!)?.state.logs["2026-12-30"]?.weightKg).toBe(81.6);
        expect(deviceOwner(phone)).toBe(B);
      }
    });

    it("goes on saving for the person whose plan it is, and for a quiz nobody has signed in with", async () => {
      expect((await signIn(A, { [STORAGE_KEY]: copyOf(A, true) })).saving).toBe(true);
      expect((await signIn(A, { [STORAGE_KEY]: JSON.stringify(emptyState()) })).saving).toBe(true);
    });

    it("lets the next page wait when the server did not say who it is", async () => {
      expect(await signIn(null, { [STORAGE_KEY]: copyOf(A, true) })).toMatchObject({ saving: true, waits: true });
    });
  });

  it("keeps what the first person had not saved, for them alone, and gives it back when they return", () => {
    const phone = box({ [STORAGE_KEY]: copyOf(A, true) });
    claimDevice(B, phone);
    phone.setItem(STORAGE_KEY, copyOf(B, false)); // B uses the app; everything of theirs reaches their account
    expect(claimDevice(A, phone)).toBe("restored");
    const back = readSaved(phone.getItem(STORAGE_KEY)!)!;
    expect(back.sync?.user).toBe(A);
    expect(back.state.logs["2026-12-30"]?.weightKg).toBe(81.6);
    // B had nothing unsaved, so nothing of B stays behind either.
    expect([...phone.items.keys()].filter((k) => k.startsWith(KEPT_PREFIX))).toEqual([]);
  });

  it("keeps nothing at all of a person whose account already has everything", () => {
    const phone = box({ [STORAGE_KEY]: copyOf(A, false) });
    expect(claimDevice(B, phone)).toBe("fresh");
    expect([...phone.items.keys()]).toEqual([]);
  });

  it("never gives a kept copy to anybody but its owner, even under a forged key", () => {
    const phone = box({ [STORAGE_KEY]: copyOf(A, false), [KEPT_PREFIX + B]: JSON.stringify({ at: Date.now(), saved: copyOf(A, true) }) });
    expect(claimDevice(B, phone)).toBe("fresh");
    expect(phone.getItem(STORAGE_KEY)).toBeNull();
  });

  it("leaves the same person's copy, and a quiz nobody has signed in with yet, exactly as they were", () => {
    const mine = copyOf(A, true);
    const phone = box({ [STORAGE_KEY]: mine, [PUSH_PREFS_STORAGE_KEY]: "kept" });
    expect(claimDevice(A, phone)).toBe("same");
    expect(phone.getItem(STORAGE_KEY)).toBe(mine);
    expect(phone.getItem(PUSH_PREFS_STORAGE_KEY)).toBe("kept");
    const quiz = JSON.stringify({ ...emptyState(), sync: null });
    const fresh = box({ [STORAGE_KEY]: quiz });
    expect(claimDevice(B, fresh)).toBe("same");
    expect(fresh.getItem(STORAGE_KEY)).toBe(quiz);
  });

  it("gives a kept copy back after the person in between signed out, but never over a quiz that is waiting", () => {
    const phone = box({ [STORAGE_KEY]: copyOf(A, true) });
    claimDevice(B, phone);
    phone.removeItem(STORAGE_KEY); // B signed out: the phone is nobody's
    expect(hasKeptCopies(phone)).toBe(true);
    expect(claimDevice(B, phone)).toBe("same"); // nothing of B is waiting
    expect(phone.getItem(STORAGE_KEY)).toBeNull();
    expect(claimDevice(A, phone)).toBe("restored");
    expect(readSaved(phone.getItem(STORAGE_KEY)!)!.state.logs["2026-12-30"]?.weightKg).toBe(81.6);
    expect(hasKeptCopies(phone)).toBe(false);
  });

  it("files a quiz taken by a signed-out visitor under nobody, not under the account that was here before", () => {
    const phone = box({ [STORAGE_KEY]: copyOf(A, true), [PUSH_PREFS_STORAGE_KEY]: "A's times" });
    expect(releaseDevice(phone)).toBe(true);
    // The visitor starts from nothing. What A had not saved waits for A alone.
    expect(phone.getItem(STORAGE_KEY)).toBeNull();
    expect(phone.getItem(PUSH_PREFS_STORAGE_KEY)).toBeNull();
    expect(phone.getItem(KEPT_PREFIX + A)).not.toBeNull();
    expect(releaseDevice(phone)).toBe(false); // nobody's already: nothing to do
  });

  it("keeps at most three waiting copies and drops them after 30 days", () => {
    const phone = box();
    const now = Date.UTC(2027, 0, 1);
    const users = [A, B, "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444", "55555555-5555-4555-8555-555555555555"];
    users.forEach((user, i) => {
      phone.setItem(STORAGE_KEY, copyOf(user, true));
      claimDevice(users[i + 1] ?? "66666666-6666-4666-8666-666666666666", phone, now + i * 1000);
    });
    expect([...phone.items.keys()].filter((k) => k.startsWith(KEPT_PREFIX))).toHaveLength(3);
    phone.setItem(STORAGE_KEY, copyOf(A, false));
    claimDevice(B, phone, now + 31 * 86_400_000);
    expect([...phone.items.keys()].filter((k) => k.startsWith(KEPT_PREFIX))).toEqual([]);
  });

  it("clears every small per-person choice the other modules keep on the phone", () => {
    const kept = { ...Object.fromEntries(DEVICE_KEYS.map((k) => [k, "this phone's"])), [`${KEPT_PREFIX}${B}`]: "waiting for B", "another-app": "not ours" };
    const phone = box({ ...kept, ...Object.fromEntries(THEIRS.map((k) => [k, "1"])), "easylean:something-new": "1" });
    clearPersonalKeys(phone);
    expect(Object.fromEntries(phone.items)).toEqual(kept);
  });

  it("has decided for every key in the code whether it stays, so a new one is never kept by accident", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.tsx?$/.test(f.name) ? [`${dir}/${f.name}`] : []));
    const found = new Set(["app", "components", "lib"].flatMap(files).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/_(?:KEY|PREFIX) = "((?:autopilot30:|easylean:|easyLean\.)[^"]+)"/g)].map((m) => m[1])));
    const notKeys = ["easylean:grocery-list", "easylean:finishSetupThisOpen"]; // session only, and theirs
    for (const key of found) expect([...DEVICE_KEYS, ...THEIRS, ...notKeys, "easylean:plan-reveal-seen:"], key).toContain(key);
  });
});

const recipe = (id: string, updatedAt = "2026-12-30T10:00:00.000Z") => ({ id, updatedAt }) as AppState["customRecipes"][number];

describe("a recipe is never lost because its upload failed", () => {
  const sender = (answers: Record<string, Sent[]>) => {
    const sent: string[] = [];
    const next = (id: string) => answers[id]?.shift() ?? "ok";
    return { sent, save: async (r: { id: string }) => (sent.push(`save ${r.id}`), next(r.id)), remove: async (id: string) => (sent.push(`delete ${id}`), next(id)) };
  };

  it("keeps a recipe on the list until the account has it, and sends it again", async () => {
    let state = { customRecipes: [recipe("custom-a")], ...recipeToSend({}, "custom-a") };
    expect(hasUnsentRecipes(state)).toBe(true);
    const account = sender({ "custom-a": ["retry", "retry", "ok"] });
    for (let open = 0; open < 2; open++) {
      state = { ...state, ...settleRecipes(state, await sendUnsentRecipes(state, account)) };
      expect(state.recipesUnsent).toEqual(["custom-a"]); // offline, or the server was busy: still owed
    }
    state = { ...state, ...settleRecipes(state, await sendUnsentRecipes(state, account)) };
    expect(hasUnsentRecipes(state)).toBe(false);
    expect(account.sent).toEqual(["save custom-a", "save custom-a", "save custom-a"]);
  });

  it("keeps a recipe owed when it was changed again while the first upload was on its way", async () => {
    const before = { customRecipes: [recipe("custom-a")], ...recipeToSend({}, "custom-a") };
    const done = await sendUnsentRecipes(before, sender({}));
    const after = { ...before, customRecipes: [recipe("custom-a", "2026-12-30T10:05:00.000Z")] };
    expect(settleRecipes(after, done).recipesUnsent).toEqual(["custom-a"]);
  });

  it("stops asking for a recipe the account refuses for what it is, and never blocks the others", async () => {
    const state = { customRecipes: [recipe("custom-a"), recipe("custom-b")], recipesUnsent: ["custom-a", "custom-b"] };
    const lists = settleRecipes(state, await sendUnsentRecipes(state, sender({ "custom-a": ["rejected"], "custom-b": ["retry"] })));
    expect(lists.recipesUnsent).toEqual(["custom-b"]);
  });

  it("tells the account about a delete until it lets go, so the recipe cannot come back", async () => {
    let state = { customRecipes: [] as AppState["customRecipes"], ...recipeToDelete({ recipesUnsent: ["custom-a"] }, "custom-a") };
    expect(state.recipesUnsent).toEqual([]);
    const account = sender({ "custom-a": ["retry", "ok"] });
    state = { ...state, ...settleRecipes(state, await sendUnsentRecipes(state, account)) };
    expect(state.recipeDeletesUnsent).toEqual(["custom-a"]);
    state = { ...state, ...settleRecipes(state, await sendUnsentRecipes(state, account)) };
    expect(hasUnsentRecipes(state)).toBe(false);
  });

  it("remembers what is owed across a reload and a sync with the account", () => {
    const state: AppState = { ...emptyState(), recipesUnsent: ["custom-a"], recipeDeletesUnsent: ["custom-b"] };
    expect(isAppState(JSON.parse(JSON.stringify(state)))).toBe(true);
    expect(hydrateState(JSON.parse(JSON.stringify(state)) as AppState).recipesUnsent).toEqual(["custom-a"]);
    const merged = fromEntries(toEntries(emptyState()), state);
    expect([merged.recipesUnsent, merged.recipeDeletesUnsent]).toEqual([["custom-a"], ["custom-b"]]);
    expect(hydrateState({ ...emptyState(), recipesUnsent: "nonsense" as unknown as string[] }).recipesUnsent).toEqual([]);
  });

  it("counts an owed recipe as unsaved when the phone changes hands, so it waits for its owner", () => {
    const state: AppState = { ...emptyState(), recipesUnsent: ["custom-a"] };
    const phone = box({ [STORAGE_KEY]: JSON.stringify({ ...state, sync: { user: A, rev: 1, saved: toEntries(state) } }) });
    claimDevice(B, phone);
    expect(phone.getItem(KEPT_PREFIX + A)).not.toBeNull();
  });
});

describe("marking a meal eaten twice in a row by accident", () => {
  it("counts the first tap at once and ignores the second when it lands on the next meal's button", () => {
    let time = 1_000;
    const guard = createSameSpotGuard(() => time);
    expect(guard.tap("2026-12-30-breakfast", true)).toBe(true);
    time += 250; // the double tap: by now lunch has taken breakfast's place
    expect(guard.tap("2026-12-30-lunch", true)).toBe(false);
    time += SAME_SPOT_MS;
    expect(guard.tap("2026-12-30-lunch", true)).toBe(true); // a deliberate tap a moment later
  });

  it("never holds up taking a mark back, or a second tap on the same meal", () => {
    let time = 0;
    const guard = createSameSpotGuard(() => time);
    expect(guard.tap("dinner", true)).toBe(true);
    time += 100;
    expect(guard.tap("lunch", false)).toBe(true);
    expect(guard.tap("lunch", false)).toBe(true);
    time += 100;
    expect(guard.tap("lunch", true)).toBe(true);
  });

  it("ignores the second tap when taking a mark back moved another meal into that spot", () => {
    let time = 0;
    const guard = createSameSpotGuard(() => time);
    expect(guard.tap("lunch", false)).toBe(true); // lunch is not eaten after all; breakfast's button takes its place
    time += 200;
    expect(guard.tap("breakfast", true)).toBe(false);
  });
});

describe("signing out stops reminders on this phone only", () => {
  const phone = (endpoint: string | null) => {
    const log: string[] = [];
    const subscription = endpoint ? { endpoint, unsubscribe: async () => (log.push("unsubscribed"), true) } : null;
    return {
      log,
      deps: {
        registration: async () => ({ pushManager: { getSubscription: async () => subscription }, getNotifications: async () => [{ close: () => void log.push("closed") }] }),
        forget: async (sent: string) => void log.push(`forget ${sent}`),
      },
    };
  };

  it("has the account forget exactly this device, drops the subscription and clears shown reminders", async () => {
    const { log, deps } = phone("https://fcm.googleapis.com/this-phone");
    await stopRemindersHere(true, deps);
    expect(log).toEqual(["forget https://fcm.googleapis.com/this-phone", "unsubscribed", "closed"]);
  });

  it("drops a subscription left behind by somebody else without speaking for them", async () => {
    const { log, deps } = phone("https://fcm.googleapis.com/their-phone");
    await stopRemindersHere(false, deps);
    expect(log).toEqual(["unsubscribed", "closed"]);
  });

  it("never asks the account anything without a device to name, and never keeps sign-out waiting", async () => {
    const { log, deps } = phone(null);
    await stopRemindersHere(true, deps);
    expect(log).toEqual(["closed"]);
    expect(await thisDeviceEndpoint(phone("https://fcm.googleapis.com/this-phone").deps)).toBe("https://fcm.googleapis.com/this-phone");
    expect(await thisDeviceEndpoint(deps)).toBeNull();
    expect(await thisDeviceEndpoint({ registration: () => new Promise(() => {}), timeoutMs: 30 })).toBeNull();
    const started = Date.now();
    await stopRemindersHere(true, { registration: () => new Promise(() => {}), forget: async () => {}, timeoutMs: 30 });
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe("files a page loaded before the service worker was in charge", () => {
  it("lists our build files once each, and nothing else", () => {
    const origin = "https://easylean.app";
    const entries = [
      "https://easylean.app/_next/static/chunks/lazy-1.js",
      "https://easylean.app/_next/static/chunks/lazy-1.js",
      "https://easylean.app/_next/static/css/app.css?dpl=1",
      "https://easylean.app/_next/static/media/font.woff2",
      "https://easylean.app/api/access",
      "https://easylean.app/meals/el001.webp",
      "https://evil.example/_next/static/chunks/x.js",
      "https://easylean.app/_next/static/%2e%2e/%2e%2e/api/x.js",
    ].map((name) => ({ name }));
    expect(loadedBuildFiles(entries, origin)).toEqual(["/_next/static/chunks/lazy-1.js", "/_next/static/css/app.css?dpl=1", "/_next/static/media/font.woff2"]);
  });
});

describe("one renewal per sign-in, however many requests arrive together", () => {
  beforeEach(() => forgetRenewals());
  const fresh = { name: SESSION_COOKIE, value: "new-session", options: { maxAge: 34_560_000 } };
  const removal = { name: SESSION_COOKIE, value: "", options: { maxAge: 0 } };

  it("renews once for a burst and hands every request the same cookie", async () => {
    let asked = 0;
    const renew = async () => {
      asked++;
      await new Promise((done) => setTimeout(done, 20));
      return { set: [fresh], gone: false };
    };
    const answers = await Promise.all(Array.from({ length: 8 }, () => renewOnce("cookie-1", renew)));
    expect(asked).toBe(1);
    for (const cookies of answers) expect(cookies).toEqual([fresh]);
    // A straggler that still carries the old cookie gets the same answer instead of a second renewal.
    expect(await renewOnce("cookie-1", renew)).toEqual([fresh]);
    expect(asked).toBe(1);
    // Somebody else's cookie is its own matter.
    await renewOnce("cookie-2", renew);
    expect(asked).toBe(2);
  });

  it("renews again once the shared answer has aged out", async () => {
    let time = 0;
    let asked = 0;
    const renew = async () => (asked++, { set: [fresh], gone: false });
    await renewOnce("k", renew, () => time);
    time += 16_000;
    await renewOnce("k", renew, () => time);
    expect(asked).toBe(2);
  });

  it("does not sign anybody out because a renewal failed", async () => {
    let time = 0;
    let asked = 0;
    const busy = async () => (asked++, { set: [removal], gone: false });
    expect(await renewOnce("k", busy, () => time)).toEqual([]);
    // It also does not hammer the sign-in service while it is struggling.
    expect(await renewOnce("k", busy, () => time)).toEqual([]);
    expect(asked).toBe(1);
    time += 11_000;
    expect(await renewOnce("k", async () => (asked++, { set: [fresh], gone: false }), () => time)).toEqual([fresh]);
    expect(asked).toBe(2);
  });

  it("does sign out when the service says the sign-in is over, and tells that from a lost race", async () => {
    expect(await renewOnce("k", async () => ({ set: [removal], gone: true }))).toEqual([removal]);
    expect(signInIsOver({ code: "refresh_token_not_found" })).toBe(true);
    expect(signInIsOver({ code: "session_not_found" })).toBe(true);
    expect(signInIsOver({ code: "refresh_token_already_used" })).toBe(true); // past the ten seconds in which a sibling is still answered
    expect(signInIsOver({ code: "over_request_rate_limit" })).toBe(false);
    expect(signInIsOver(null)).toBe(false);
  });

  it("forwards the clean-up of a cookie piece that a good renewal no longer needs", () => {
    const piece = { name: `${SESSION_COOKIE}.1`, value: "", options: { maxAge: 0 } };
    expect(cookiesToForward({ set: [fresh, piece], gone: false })).toEqual([fresh, piece]);
    expect(cookiesToForward({ set: [piece], gone: false })).toEqual([]);
  });

  it("never renews for a public file", () => {
    for (const path of ["/sw.js", "/manifest.json", "/icons/icon-192.png", "/meals/el001.webp", "/meals/thumbs/el001.webp"]) expect(isPublicFile(path)).toBe(true);
    for (const path of ["/today", "/meals", "/api/access", "/api/export.json", "/meals/el001"]) expect(isPublicFile(path)).toBe(false);
  });
});

describe("the server's paywall switch is read when a request comes in", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("follows the build until the server-only switch is set, which can switch the paywall off at once", () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    vi.stubEnv("PAYWALL_ENABLED", "");
    expect(paywallEnforced()).toBe(true);
    for (const on of ["true", "TRUE", "1"]) {
      vi.stubEnv("PAYWALL_ENABLED", on);
      expect(paywallEnforced()).toBe(true);
    }
    vi.stubEnv("PAYWALL_ENABLED", "typo");
    expect(paywallEnforced()).toBe(true); // an unreadable value never switches anything
    expect(said).not.toHaveBeenCalled();
    for (const off of ["false", "0"]) {
      vi.stubEnv("PAYWALL_ENABLED", off);
      expect(paywallEnforced()).toBe(false);
    }
    expect(said).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });

  it("never locks people out of a build whose screens cannot take a payment", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "false");
    vi.stubEnv("PAYWALL_ENABLED", "true");
    expect(paywallEnforced()).toBe(false);
    vi.restoreAllMocks();
  });
});

/* ---------- Against the real routes, a pretend Supabase and the real database rules ---------- */

let supabase: FakeSupabase;
let ip = 1;
const headers = () => ({ host: "site.test", "x-ip": `198.51.100.${ip}`, "user-agent": "Test Browser 1" });
const send = (method: string, path: string, body: unknown = {}) => new Request(`http://site.test${path}`, { method, body: JSON.stringify(body), headers: headers() });
const join = async (email: string) => (await signup(send("POST", "/api/auth/signup", { ...AGREED, email, password: "long enough" }))).status;
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
const renewals = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("grant_type=refresh_token")).length;

describe("with the real routes", () => {
  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    jar = new Map();
    ip++;
    forgetRenewals();
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SITE_URL: "https://real.example", CLIENT_IP_HEADER: "x-ip", NEXT_PUBLIC_PAYWALL_ENABLED: "false",
      VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private",
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps somebody signed in when the app is reopened after an hour and eight requests arrive at once", async () => {
    supabase.lasts = 30; // already inside the margin in which a sign-in counts as expired
    expect(await join("reopen@example.com")).toBe(200);
    supabase.lasts = 3600;
    const old = cookieHeader();
    const before = renewals();
    const paths = ["/today", "/api/access", "/meals", "/groceries", "/progress", "/settings", "/api/subscription", "/today?week=1"];
    const answers = await Promise.all(paths.map((path) => proxy(new NextRequest(`https://site.test${path}`, { headers: { ...headers(), cookie: old } }))));
    expect(renewals() - before).toBe(1);
    for (const answer of answers) {
      expect(answer.headers.get("location")).toBeNull(); // nobody was sent to the sign-in page
      const set = answer.headers.getSetCookie().filter((c) => c.startsWith(SESSION_COOKIE));
      expect(set.length).toBeGreaterThan(0);
      expect(set.every((c) => !/Max-Age=0/i.test(c))).toBe(true);
    }
    // Public files in the same burst don't renew anything.
    await proxy(new NextRequest("https://site.test/sw.js", { headers: { ...headers(), cookie: old } }));
    expect(renewals() - before).toBe(1);
  });

  it("leaves the cookie alone when the sign-in service is too busy to renew it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    supabase.lasts = 30;
    await join("busy@example.com");
    supabase.lasts = 3600;
    const old = cookieHeader();
    const real = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) =>
      String(url).includes("grant_type=refresh_token")
        ? Response.json({ code: 429, error_code: "over_request_rate_limit", msg: "Too many requests" }, { status: 429 })
        : real(url as string, init as RequestInit));
    const answer = await proxy(new NextRequest("https://site.test/api/access", { headers: { ...headers(), cookie: old } }));
    expect(answer.headers.getSetCookie().filter((c) => c.startsWith(SESSION_COOKIE))).toEqual([]);
    // The service recovers: the same cookie still renews.
    vi.mocked(fetch).mockImplementation(real);
    forgetRenewals();
    const later = await proxy(new NextRequest("https://site.test/today", { headers: { ...headers(), cookie: old } }));
    expect(later.headers.get("location")).toBeNull();
    expect(later.headers.getSetCookie().some((c) => c.startsWith(SESSION_COOKIE) && !/Max-Age=0/i.test(c))).toBe(true);
  });

  it("forgets one named device on sign-out and refuses to forget them all at once", async () => {
    await join("phones@example.com");
    const device = (n: number) => ({ endpoint: `https://fcm.googleapis.com/${n}`, keys: { p256dh: "k", auth: "a" } });
    for (const n of [1, 2]) expect((await subscribe(send("POST", "/api/push/subscribe", device(n)))).status).toBe(200);
    const left = async () => (await supabase.pg.query<{ endpoint: string }>("select endpoint from public.push_subscriptions order by endpoint")).rows.map((r) => r.endpoint);
    expect((await forgetDevice(send("DELETE", "/api/push/subscribe", {}))).status).toBe(400);
    expect(await left()).toEqual(["https://fcm.googleapis.com/1", "https://fcm.googleapis.com/2"]);
    expect((await forgetDevice(send("DELETE", "/api/push/subscribe", { endpoint: "https://fcm.googleapis.com/1" }))).status).toBe(200);
    expect(await left()).toEqual(["https://fcm.googleapis.com/2"]); // the other phone keeps its reminders
  });

  it("has the account forget this device in the very request that signs out", async () => {
    await join("leaving@example.com");
    const device = (n: number) => ({ endpoint: `https://fcm.googleapis.com/${n}`, keys: { p256dh: "k", auth: "a" } });
    for (const n of [1, 2]) await subscribe(send("POST", "/api/push/subscribe", device(n)));
    expect((await signout(send("POST", "/api/auth/signout", { endpoint: "https://fcm.googleapis.com/1" }))).status).toBe(200);
    expect((await supabase.pg.query<{ endpoint: string }>("select endpoint from public.push_subscriptions")).rows.map((r) => r.endpoint)).toEqual(["https://fcm.googleapis.com/2"]);
    expect([...jar.keys()].filter((k) => k.startsWith(SESSION_COOKIE))).toEqual([]); // and signed out
  });

  it("counts only real reviews toward the daily cap", async () => {
    await join("typos@example.com");
    for (let i = 0; i < 6; i++) expect((await review(send("POST", "/api/reviews", { rating: 9 }))).status).toBe(400);
    expect((await review(send("POST", "/api/reviews", { rating: 4 }))).status).toBe(200);
  });

  it("counts a limit in the database, so a second server instance cannot be used to start over", async () => {
    await join("reviews@example.com");
    const post = () => review(send("POST", "/api/reviews", { rating: 5 }));
    for (let i = 0; i < 5; i++) expect((await post()).status).toBe(200);
    expect((await post()).status).toBe(429);
    // A fresh instance has an empty count in memory. The database still remembers.
    vi.resetModules();
    const again = (await import("@/app/api/reviews/route")).POST;
    expect((await again(send("POST", "/api/reviews", { rating: 5 }))).status).toBe(429);
    expect((await supabase.pg.query("select 1 from public.app_reviews")).rows).toHaveLength(5);
  });

  it("lets everybody in the moment the server-only switch says off, without a new build", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await join("free@example.com");
    const paid = async () => ((await (await access(new Request("http://site.test/api/access", { headers: headers() }))).json()) as { paid: boolean }).paid;
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    expect(await paid()).toBe(false); // paywall on, and this account has not paid
    vi.stubEnv("PAYWALL_ENABLED", "false");
    expect(await paid()).toBe(true);
    vi.stubEnv("PAYWALL_ENABLED", "true");
    expect(await paid()).toBe(false);
  });
});

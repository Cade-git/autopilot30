import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { coversRecipeImport } from "@/lib/consentVersion";
import { todayKey } from "@/lib/dates";
import { DEVICE_KEYS } from "@/lib/deviceOwner";
import { keepPermitted, newPerson } from "@/lib/household";
import { dropInvite, keepInvite, keptInvite } from "@/lib/householdApi";
import { HOUSEHOLD_NOTICE, householdSharingOpen } from "@/lib/householdNotice";
import { takeView } from "@/lib/householdPlan";
import { NO_HOUSEHOLD, type HouseholdView } from "@/lib/householdView";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import { foodAmount, storeAmount } from "@/lib/logic/storeFoods";
import type { AppState } from "@/lib/types";
import { person } from "./foodState";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("adding somebody", () => {
  it("keeps no name or foods without the cook's word", () => {
    const typed = { ...newPerson("a"), name: "Sam", avoid: ["fish"], vegetarian: true };
    expect(keepPermitted({ people: [typed] })!.people).toEqual([{ ...newPerson("a"), vegetarian: undefined }]);
    expect(keepPermitted({ people: [{ ...typed, permitted: true }] })!.people[0]).toMatchObject({ name: "Sam", avoid: ["fish"], vegetarian: true });
  });
  it("shows the exact lines, with a box that starts empty and blocks", () => {
    const view = read("components/household/CookView.tsx");
    for (const line of ["Standard serving size, not a diet plan.", "I have permission to add this person&apos;s name and food preferences."]) expect(view).toContain(line);
    expect(view).toContain("const [allowed, setAllowed] = useState(false)");
    expect(view).toContain("disabled={!allowed}");
    expect(view).toContain("<AllergenNote />");
    expect(read("components/legal/AllergenNote.tsx")).toContain("Foods you avoid are preferences, not an allergy check. Check labels and ingredients before you eat.");
  });
});

describe("somebody who left", () => {
  const joinedView = (people: HouseholdView["people"]): HouseholdView => ({ ...NO_HOUSEHOLD, role: Object.keys(people).length ? "cook" : "none", me: "cook", people });
  const SAM = { name: "Sam", avoid: ["mushrooms"], dinners: {} };
  it("is gone from the cook's table, and others stay", () => {
    const start: AppState = { ...person(), household: { people: [{ ...newPerson("sam"), name: "Sammy", permitted: true }, { ...newPerson("kid"), name: "Kim", permitted: true }], invited: true } };
    const here = takeView(start, joinedView({ sam: SAM }), todayKey()).state;
    expect(here.household!.people.map((p) => [p.id, p.joined])).toEqual([["sam", true], ["kid", undefined]]);
    // Also after the app was closed in between, when only the saved table is left.
    for (const before of [here, { ...here, linked: undefined }]) {
      const after = takeView(before, joinedView({}), todayKey()).state;
      expect(after.household!.people.map((p) => p.id)).toEqual(["kid"]);
      expect(after.linked).toBeUndefined();
      expect(JSON.stringify(after)).not.toMatch(/Sammy|"sam"/);
    }
  });
  it("leaves nothing when they were the only one, on either phone", () => {
    const cook = takeView({ ...person(), household: { people: [newPerson("sam")], invited: true } }, joinedView({ sam: SAM }), todayKey()).state;
    expect(takeView(cook, joinedView({}), todayKey()).state.household).toBeUndefined();
    const member = takeView(person(), { ...NO_HOUSEHOLD, role: "member", me: "sam", cookName: "Dana" }, todayKey()).state;
    expect(member.sharedDinners).toBeDefined();
    expect(takeView(member, NO_HOUSEHOLD, todayKey()).state).toMatchObject({ sharedDinners: undefined, household: undefined });
  });
});

describe("a kept invitation", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it("goes after 7 days, and older ones without a date go at once", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
    vi.useFakeTimers({ now: Date.parse("2026-12-30T12:00:00Z") });
    keepInvite("abc");
    vi.setSystemTime(Date.parse("2027-01-06T11:59:00Z"));
    expect(keptInvite()).toBe("abc");
    vi.setSystemTime(Date.parse("2027-01-06T12:00:00Z"));
    expect(keptInvite()).toBeNull();
    expect(store.size).toBe(0);
    store.set("easylean:join", "plain-token");
    expect(keptInvite()).toBeNull();
    expect(store.size).toBe(0);
    keepInvite("abc");
    dropInvite();
    expect(store.size).toBe(0);
  });
  it("goes at sign-out", () => {
    expect(read("lib/store.tsx").split("dropInvite();")).toHaveLength(3);
    expect(read("components/account/AgreeForm.tsx")).toContain("dropInvite();");
  });
  it("is there after another account's copy made way on this phone", () => {
    expect(DEVICE_KEYS).toContain("easylean:join");
  });
});

describe("what others at the table share", () => {
  it("goes as soon as the page belongs to somebody else, or to nobody", () => {
    const store = read("lib/store.tsx");
    for (const leaving of ["if (theirs) claimDevice(user);", "if (over) {", 'if (veil.current === "over" && releaseDevice()) {', "storage.clear();", "const forgetEverything = "]) {
      expect(store.split(leaving)).toHaveLength(2);
      expect(store.split(leaving)[1].slice(0, 500), leaving).toContain("forgetTable();");
    }
  });
});

describe("the notice", () => {
  it("keeps sharing closed while a text is missing", () => {
    const complete = [HOUSEHOLD_NOTICE.cookText, HOUSEHOLD_NOTICE.cookCheckbox, HOUSEHOLD_NOTICE.joinText, HOUSEHOLD_NOTICE.joinCheckbox].every(Boolean);
    expect(householdSharingOpen()).toBe(complete);
  });
});

describe("recipe import agreement", () => {
  it("outlives a later Terms or Privacy Policy, and not an earlier one", () => {
    expect(coversRecipeImport(TERMS_VERSION, PRIVACY_VERSION)).toBe(true);
    expect(coversRecipeImport("2026-12-30.1", "2026-12-30.1")).toBe(true);
    expect(coversRecipeImport("2027-01-05", "2026-12-30.10")).toBe(true);
    expect(coversRecipeImport("2026-12-30.1", "2026-12-30")).toBe(false);
    expect(coversRecipeImport("2026-12-29.9", "2027-01-05")).toBe(false);
    // The last text before recipe import itself was rewritten.
    expect(coversRecipeImport("2026-12-28.3", "2026-12-29.3")).toBe(false);
    for (const file of ["lib/server/recipeAi/gate.ts", "app/api/recipes/parse/route.ts"]) expect(read(file)).not.toContain("currentConsentDenied");
  });
});

describe("seasonings and oils on the list", () => {
  const buy = (name: string, qty: number, unit: string) => { const a = storeAmount(foodAmount({ name, qty, unit, aisle: "pantry_frozen" })); return `${a.qty} ${a.unit}`; };
  it("are a bottle, jar or can, never spoons", () => {
    const cases: [string, string][] = [["Olive oil", "bottle"], ["Extra-virgin olive oil", "bottle"], ["Avocado oil", "bottle"], ["Vegetable oil", "bottle"], ["Olive oil spray", "can"], ["Cooking spray", "can"],
      ["Ground cumin", "jar"], ["Paprika", "jar"], ["Smoked paprika", "jar"], ["Curry powder", "jar"], ["Dried oregano", "jar"], ["Vanilla extract", "bottle"], ["Baking powder", "can"]];
    for (const [name, unit] of cases) for (const [qty, spoon] of [[3.75, "tsp"], [2, "tbsp"]] as const) expect([name, buy(name, qty, spoon)]).toEqual([name, `1 ${unit}`]);
  });
  it("leaves foods that aren't seasonings alone", () => {
    expect(buy("Oat milk", 2, "cup")).toMatch(/cup|carton/);
  });
});

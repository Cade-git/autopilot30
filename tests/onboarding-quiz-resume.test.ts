import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STORAGE_KEY } from "@/lib/config";
import {
  ONBOARDING_DRAFT_KEY,
  ONBOARDING_DRAFT_VERSION,
  ONBOARDING_STEP_COUNT,
  clampOnboardingStep,
  clearOnboardingDraft,
  readOnboardingDraft,
  reconcileOnboardingDraftOwner,
  resolveOnboardingDraftOwner,
  saveOnboardingDraft,
  type OnboardingDraftAnswers,
} from "@/lib/onboardingDraft";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const ANSWERS: OnboardingDraftAnswers = {
  units: "imperial",
  sex: "female",
  age: "35",
  feet: "5",
  inches: "5",
  cm: "165",
  weight: "180",
  goal: "155",
  activity: "light",
  gym: false,
  diet: "everything",
  meals: 3,
  pace: "steady",
  foodDislikes: ["cilantro"],
  foodLikes: ["chicken"],
};

function memoryStorage(seed: Record<string, string> = {}) {
  const data = { ...seed };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    removeItem: (key: string) => {
      delete data[key];
    },
  };
}

describe("onboarding quiz resume", () => {
  it("saves and restores answers, step, version, and owner", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: "user-1", step: 4, answers: ANSWERS }, storage);
    const raw = JSON.parse(storage.data[ONBOARDING_DRAFT_KEY]) as { version: number; owner: string; step: number };
    expect(ONBOARDING_DRAFT_KEY).toBe("easylean:onboarding-draft");
    expect(raw.version).toBe(ONBOARDING_DRAFT_VERSION);
    expect(raw.owner).toBe("user-1");
    expect(raw.step).toBe(4);
    expect(readOnboardingDraft("user-1", storage)).toEqual({ step: 4, answers: ANSWERS });
  });

  it("clamps a restored step into the valid quiz range", () => {
    expect(clampOnboardingStep(0)).toBe(1);
    expect(clampOnboardingStep(-3)).toBe(1);
    expect(clampOnboardingStep(99)).toBe(ONBOARDING_STEP_COUNT);
    expect(clampOnboardingStep(3.2)).toBe(3);

    // Drafts from the seven-page quiz open on the page that now asks the same thing.
    for (const [then, now] of [[1, 1], [2, 2], [3, 3], [4, 4], [5, 4], [6, 4], [7, 5], [99, 5]]) {
      const old = memoryStorage({ [ONBOARDING_DRAFT_KEY]: JSON.stringify({ version: 1, owner: null, step: then, answers: { ...ANSWERS, gym: true } }) });
      expect(readOnboardingDraft(null, old), `old page ${then}`).toEqual({ step: now, answers: { ...ANSWERS, gym: true } });
    }
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: null, step: 4, answers: ANSWERS }, storage);
    storage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ version: ONBOARDING_DRAFT_VERSION, owner: null, step: 99, answers: ANSWERS }),
    );
    expect(readOnboardingDraft(null, storage)?.step).toBe(ONBOARDING_STEP_COUNT);
    storage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ version: ONBOARDING_DRAFT_VERSION, owner: null, step: 0, answers: ANSWERS }),
    );
    expect(readOnboardingDraft(null, storage)?.step).toBe(1);
  });

  it("ignores and deletes a corrupted or wrong-version draft", () => {
    const storage = memoryStorage();
    storage.setItem(ONBOARDING_DRAFT_KEY, "{not json");
    expect(readOnboardingDraft("user-1", storage)).toBeNull();
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    storage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify({ version: 99, owner: "user-1", step: 2, answers: ANSWERS }));
    expect(readOnboardingDraft("user-1", storage)).toBeNull();
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    storage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify({ version: ONBOARDING_DRAFT_VERSION, owner: "user-1", step: 2, answers: { units: "imperial" } }));
    expect(readOnboardingDraft("user-1", storage)).toBeNull();
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();
  });

  it("clears a draft whose owner does not match the current account", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: "user-a", step: 3, answers: ANSWERS }, storage);
    expect(readOnboardingDraft("user-b", storage)).toBeNull();
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    saveOnboardingDraft({ owner: "user-a", step: 3, answers: ANSWERS }, storage);
    reconcileOnboardingDraftOwner("user-b", storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    saveOnboardingDraft({ owner: "user-a", step: 3, answers: ANSWERS }, storage);
    reconcileOnboardingDraftOwner(null, storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    saveOnboardingDraft({ owner: null, step: 2, answers: ANSWERS }, storage);
    expect(readOnboardingDraft(null, storage)?.answers.weight).toBe("180");
  });

  it("claims a signed-out draft for the user who signs in and keeps the answers", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: null, step: 4, answers: ANSWERS }, storage);
    reconcileOnboardingDraftOwner("user-1", storage);
    expect(readOnboardingDraft("user-1", storage)).toEqual({ step: 4, answers: ANSWERS });
    expect(JSON.parse(storage.data[ONBOARDING_DRAFT_KEY]).owner).toBe("user-1");
  });

  it("claims a signed-out draft when that visitor signs in and keeps step and answers", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: null, step: 4, answers: ANSWERS }, storage);

    reconcileOnboardingDraftOwner("user-1", storage);
    const claimed = JSON.parse(storage.data[ONBOARDING_DRAFT_KEY]) as {
      version: number;
      owner: string | null;
      step: number;
      answers: OnboardingDraftAnswers;
    };
    expect(claimed.version).toBe(ONBOARDING_DRAFT_VERSION);
    expect(claimed.owner).toBe("user-1");
    expect(claimed.step).toBe(4);
    expect(claimed.answers).toEqual(ANSWERS);
    expect(readOnboardingDraft("user-1", storage)).toEqual({ step: 4, answers: ANSWERS });
  });

  it("returns a claimed signed-out draft on the onboarding restore path", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: null, step: 5, answers: ANSWERS }, storage);

    expect(readOnboardingDraft("user-1", storage)).toEqual({ step: 5, answers: ANSWERS });
    const claimed = JSON.parse(storage.data[ONBOARDING_DRAFT_KEY]) as { owner: string | null; step: number };
    expect(claimed.owner).toBe("user-1");
    expect(claimed.step).toBe(5);
  });

  it("clears a draft owned by a different user and clears a corrupt draft", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: "user-a", step: 3, answers: ANSWERS }, storage);
    reconcileOnboardingDraftOwner("user-b", storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    storage.setItem(ONBOARDING_DRAFT_KEY, "{not json");
    reconcileOnboardingDraftOwner("user-1", storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();
  });

  it("clears a draft owned by a different user id", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: "user-a", step: 3, answers: ANSWERS }, storage);
    reconcileOnboardingDraftOwner("user-b", storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();
    expect(readOnboardingDraft("user-b", storage)).toBeNull();
  });

  it("clears corrupt and wrong-version drafts on reconcile", () => {
    const storage = memoryStorage();
    storage.setItem(ONBOARDING_DRAFT_KEY, "{not json");
    reconcileOnboardingDraftOwner("user-1", storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    storage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ version: 99, owner: null, step: 2, answers: ANSWERS }),
    );
    reconcileOnboardingDraftOwner("user-1", storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();
    expect(readOnboardingDraft("user-1", storage)).toBeNull();
  });

  it("clears a user-owned draft when the visitor is signed out", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: "user-1", step: 3, answers: ANSWERS }, storage);
    reconcileOnboardingDraftOwner(null, storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();
    expect(readOnboardingDraft(null, storage)).toBeNull();
  });

  it("clears the draft on completion and on sign out", () => {
    const storage = memoryStorage();
    saveOnboardingDraft({ owner: "user-1", step: 5, answers: ANSWERS }, storage);
    clearOnboardingDraft(storage);
    expect(readOnboardingDraft("user-1", storage)).toBeNull();
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    const quiz = read("components/onboarding/Onboarding.tsx");
    const store = read("lib/store.tsx");
    expect(quiz).toContain("saveOnboardingDraft");
    expect(quiz).toContain("readOnboardingDraft");
    expect(quiz).toContain("clearOnboardingDraft");
    expect(quiz).toContain("Picked up where you left off");
    expect(store).toContain("clearOnboardingDraft()");
    expect(store).toContain("reconcileOnboardingDraftOwner(user ?? null)");
    expect(store.indexOf("storage.clear();\n        clearOnboardingDraft();")).toBeGreaterThan(-1);
    expect(store).toContain("forgetDevice:");
    expect(read("components/account/AccountActions.tsx")).toContain("app.forgetDevice()");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("commitOnboarding");
    expect(read("app/onboarding/plan/page.tsx")).toContain("PublicPlanPreview");
  });

  it("does not restore another account's numbers after a stored session switch", () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({ sync: { user: "user-a", rev: 1, saved: {} } }),
    });
    expect(resolveOnboardingDraftOwner(null, false, storage)).toBe("user-a");
    expect(resolveOnboardingDraftOwner(null, true, storage)).toBeNull();
    expect(resolveOnboardingDraftOwner("user-b", true, storage)).toBe("user-b");
    saveOnboardingDraft({ owner: "user-a", step: 2, answers: ANSWERS }, storage);
    expect(readOnboardingDraft(resolveOnboardingDraftOwner("user-b", true, storage), storage)).toBeNull();
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();
  });

  it("keeps demo and filming from reading or writing the real quiz draft", () => {
    const quiz = read("components/onboarding/Onboarding.tsx");
    const draft = read("lib/onboardingDraft.ts");
    expect(quiz).toContain("persistDraft");
    expect(quiz).toContain("demoSessionActive()");
    expect(quiz).toContain("filmingSessionActive()");
    expect(quiz).toContain("!demo && !editing");
    expect(draft).toContain("demoSessionActive()");
    expect(draft).toContain("filmingSessionActive()");
    expect(read("components/demo/DemoQuiz.tsx")).toContain("<Onboarding demo");
    expect(read("lib/store.tsx")).toContain("shouldPostSync(pending, readFrom.current, m.user)");
    expect(read("lib/sync.ts")).toContain("export function shouldPostSync");
  });
});

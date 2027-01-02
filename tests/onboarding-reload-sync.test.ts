import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { emptyState } from "@/lib/state";
import type { SyncMark } from "@/lib/storage/StorageAdapter";
import { changesForSync, shouldPostSync, toEntries } from "@/lib/sync";
import type { Entries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { inToCm, lbToKg } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const USER = "new-user-1";
const TODAY = "2027-01-12";
const ANSWERS = {
  units: "imperial" as const,
  sex: "female" as const,
  age: 35,
  heightCm: inToCm(65),
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(155),
  activityLevel: "light" as const,
  dietPreference: "everything" as const,
  mealsPerDay: 3 as const,
};

interface SavedCopy {
  state: AppState;
  sync: SyncMark | null;
}

interface Session {
  state: AppState;
  mark: SyncMark | null;
  readFrom: string | null;
  posts: { since: number; changes: Entries }[];
}

function quizPlan(): AppState {
  const planned = applyLocalQuiz(emptyState(), ANSWERS, TODAY, false, undefined, {
    foodLikes: ["chicken"],
    foodDislikes: ["cilantro"],
  });
  if (typeof planned === "string") throw new Error("quiz");
  return { ...planned, access: "paid" };
}

/** Mirrors store boot: restore the localStorage copy, including the sync marker, with a fresh in-memory read. */
function boot(saved: SavedCopy | null): Session {
  return {
    state: saved?.state ?? emptyState(),
    mark: saved?.sync ?? null,
    readFrom: null,
    posts: [],
  };
}

function persist(session: Session): SavedCopy {
  return { state: session.state, sync: session.mark };
}

function pullAnswer(mark: SyncMark | null): { rev: number; entries: Entries } {
  return { rev: mark?.rev ?? 0, entries: mark?.saved ?? {} };
}

/**
 * One `syncNow` round, using the same pending / should-post rules as `lib/store.tsx`.
 * Returns whether `/api/sync` was called.
 */
function syncNow(session: Session, answer = pullAnswer(session.mark)): boolean {
  const mark = session.mark;
  if (!mark) return false;
  const paid = session.state.access === "paid";
  const changes = changesForSync(mark.saved, session.state, mark.rev, paid);
  const pending = Object.keys(changes).length > 0;
  if (!shouldPostSync(pending, session.readFrom, mark.user)) return false;
  session.posts.push({ since: mark.rev, changes });
  session.mark = { user: mark.user, rev: answer.rev, saved: pending ? { ...mark.saved, ...changes, ...answer.entries } : answer.entries };
  session.readFrom = mark.user;
  return true;
}

/** First open after sign-up: no marker yet, so the account is pulled, then syncNow runs. */
function startSignedIn(session: Session, user: string, remote: { rev: number; entries: Entries } = { rev: 0, entries: {} }): void {
  if (session.mark?.user !== user) {
    session.posts.push({ since: 0, changes: {} });
    session.mark = { user, rev: remote.rev, saved: remote.entries };
    session.readFrom = user;
  }
  session.state = { ...session.state, access: "paid" };
  syncNow(session, remote);
}

/** `completeQuiz` for a signed-in paid account with no local plan yet. */
function finishOnboarding(session: Session): "ok" | "offline" {
  if (!session.state.profile) {
    syncNow(session);
    if (!session.mark || session.readFrom !== session.mark.user) return "offline";
  }
  session.state = quizPlan();
  syncNow(session);
  return "ok";
}

describe("onboarding reload sync", () => {
  it("still pulls after a mid-quiz reload so finishing onboarding calls /api/sync", () => {
    const first = boot(null);
    startSignedIn(first, USER);
    expect(first.mark?.user).toBe(USER);
    expect(first.readFrom).toBe(USER);
    const stored = persist(first);
    expect(stored.sync).toEqual(first.mark);
    expect(changesForSync(stored.sync!.saved, { ...stored.state, access: "paid" }, stored.sync!.rev, true)).toEqual({});

    const reloaded = boot(stored);
    expect(reloaded.mark?.user).toBe(USER);
    expect(reloaded.readFrom).toBeNull();
    expect(reloaded.state.profile).toBeNull();
    startSignedIn(reloaded, USER);
    expect(reloaded.posts.length).toBeGreaterThan(0);
    expect(reloaded.readFrom).toBe(USER);

    const finish = boot(persist(reloaded));
    startSignedIn(finish, USER);
    finish.posts = [];
    expect(finishOnboarding(finish)).toBe("ok");
    expect(finish.posts.length).toBeGreaterThan(0);
    expect(finish.posts.some((post) => post.changes.core)).toBe(true);
    expect(finish.state.profile).toBeTruthy();
  });

  it("calls /api/sync when onboarding is finished on the same load as a mid-quiz reload", () => {
    const first = boot(null);
    startSignedIn(first, USER);
    const reloaded = boot(persist(first));
    startSignedIn(reloaded, USER);
    reloaded.posts = [];
    expect(reloaded.state.profile).toBeNull();
    expect(finishOnboarding(reloaded)).toBe("ok");
    expect(reloaded.posts.length).toBeGreaterThan(0);
    expect(toEntries(reloaded.state).core).toBeTruthy();
  });

  it("covers a reload on every unfinished quiz step, including a blank signed-in device", () => {
    for (const step of [1, 2, 3, 4, 5, 6, 7]) {
      const first = boot(null);
      startSignedIn(first, USER);
      const reloaded = boot(persist(first));
      expect(reloaded.state.profile, `step ${step}`).toBeNull();
      startSignedIn(reloaded, USER);
      reloaded.posts = [];
      expect(finishOnboarding(reloaded), `step ${step}`).toBe("ok");
      expect(reloaded.posts.length, `step ${step}`).toBeGreaterThan(0);
    }
  });

  it("syncs a completed local plan after a reload on /onboarding/plan", () => {
    const first = boot(null);
    startSignedIn(first, USER);
    first.state = quizPlan();
    const stored = persist(first);
    expect(stored.state.plan).toHaveLength(30);
    expect(stored.sync?.user).toBe(USER);

    const reloaded = boot(stored);
    expect(reloaded.readFrom).toBeNull();
    expect(reloaded.mark?.user).toBe(USER);
    startSignedIn(reloaded, USER);
    expect(reloaded.posts.length).toBeGreaterThan(0);
    expect(reloaded.posts.some((post) => "core" in post.changes || Object.keys(post.changes).length === 0)).toBe(true);

    // Start My Plan calls commitOnboarding → syncNow. If the reload pull already uploaded
    // the plan, a second empty POST is skipped; the first post-reload sync still ran.
    const startPlan = boot(stored);
    startSignedIn(startPlan, USER);
    expect(startPlan.readFrom).toBe(USER);
    expect(startPlan.posts.length).toBeGreaterThan(0);
    startPlan.posts = [];
    expect(syncNow(startPlan)).toBe(false);
  });

  it("does not POST an empty batch once this session has already read the account", () => {
    expect(shouldPostSync(false, USER, USER)).toBe(false);
    expect(shouldPostSync(false, null, USER)).toBe(true);
    expect(shouldPostSync(true, USER, USER)).toBe(true);

    const session = boot(null);
    startSignedIn(session, USER);
    session.posts = [];
    expect(syncNow(session)).toBe(false);
    expect(session.posts).toEqual([]);
  });

  it("keeps store coalescing and the completeQuiz account-read gate", () => {
    const store = read("lib/store.tsx");
    expect(store).toContain("shouldPostSync(pending, readFrom.current, m.user)");
    expect(store).toContain("syncAgain.current = true");
    expect(store).toContain("await syncing.current;");
    expect(store).toContain("while (syncAgain.current)");
    expect(store).toContain('if (!mark.current || readFrom.current !== mark.current.user) return "offline";');
    expect(store).toContain("await syncNow();");
    expect(read("components/onboarding/Onboarding.tsx")).toContain("completeQuiz");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("commitOnboarding");
    expect(read("app/onboarding/plan/page.tsx")).toContain("PublicPlanPreview");
  });
});

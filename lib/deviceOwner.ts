import { STORAGE_KEY } from "./config";
import { visitorsKeys } from "./insights/forget";
import { hasPendingQuiz } from "./onboardingGate";
import { readSaved } from "./storage/localStorageAdapter";
import { changesSince, toEntries } from "./sync";

/** Where a person's unsaved copy waits while somebody else uses this phone. Their account id follows. */
export const KEPT_PREFIX = `${STORAGE_KEY}:kept:`;
const KEPT_MAX = 3;
const KEPT_DAYS = 30;

const HOLD_KEY = "easylean:who";

/**
 * What stays when somebody leaves: it says something about this phone or this visit, not about a person. Everything else
 * the app ever wrote is one person's and goes, so a new key is private until it is listed here. A saved "yes" to
 * reminders, for one, would switch reminders on for whoever signs in next.
 */
export const DEVICE_KEYS: readonly string[] = [
  STORAGE_KEY, // moved out of the way by park(), or removed by the store
  "autopilot30:library", // the same meals for everybody
  HOLD_KEY,
  "easylean:account-deleted",
  "easylean:onboarding-draft", // has an owner of its own: lib/onboardingDraft.ts
  "easylean:ref", // the link this visitor came from
  "easylean:utm_source",
  "easylean:join", // the invitation this visitor opened, for after the sign-in. Sign-out and its 7 days end it.
  "easylean:prompt-slot", // one question a day on one phone, whoever holds it
  "easylean:prompt-session",
  "easylean:prompt-install-day",
  "easyLean.installBannerDismissed",
  "easylean:a2hs:card", // the Home Screen belongs to the phone
  "easylean:a2hs:installed",
  "easyLean.updateSeenBuildId",
  "easyLean.updateBannerSessionDismissed",
  "easyLean.reloadedForBuildId",
  "autopilot30:demo",
  "autopilot30:demo-state",
  "autopilot30:filming",
  "autopilot30:filming-state",
];

const OURS = /^(?:autopilot30:|easylean:|easyLean\.)/;
const isPersonal = (key: string) => OURS.test(key) && !key.startsWith(KEPT_PREFIX) && !DEVICE_KEYS.includes(key);

type Box = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const browserBox = (): Box | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // blocked
  }
};

/** The account the copy on this device belongs to. Null for a quiz nobody has signed in with yet. */
export function deviceOwner(box: Box | null = browserBox()): string | null {
  try {
    const raw = box?.getItem(STORAGE_KEY);
    const user = raw ? (JSON.parse(raw) as { sync?: { user?: unknown } | null }).sync?.user : null;
    return typeof user === "string" && user ? user : null;
  } catch {
    return null;
  }
}

/**
 * Somebody is signing in from this tab, on a phone that holds an account's plan. Whose it will be is not known yet.
 * Called as the Google button is pressed. The copy here, and the photo Today would open on, wait for the answer.
 */
export function hideUntilKnown(): void {
  if (!deviceOwner()) return;
  try {
    window.sessionStorage.setItem(HOLD_KEY, "1");
    window.localStorage.removeItem("easylean:opening");
  } catch {
    // Blocked: the check after the page opens still clears another person's copy.
  }
}

/** True from then until the server has said who signed in, also after a reload. */
export function waitingForOwner(): boolean {
  try {
    return window.sessionStorage.getItem(HOLD_KEY) === "1";
  } catch {
    return false;
  }
}

export function ownerKnown(): void {
  try {
    window.sessionStorage.removeItem(HOLD_KEY);
  } catch {
    // Blocked, so it was never set.
  }
}

/** Whether a saved copy holds anything its account doesn't have yet. A copy that can't be read counts, to be safe. */
function hasUnsaved(raw: string): boolean {
  const saved = readSaved(raw);
  if (!saved?.sync) return true;
  const { state, sync } = saved;
  if (state.recipePlanUnsent || state.recipesUnsent?.length || state.recipeDeletesUnsent?.length) return true;
  return Object.keys(changesSince(sync.saved, toEntries(state))).length > 0;
}

function keptCopies(box: Box): { key: string; at: number }[] {
  const found: { key: string; at: number }[] = [];
  for (let i = 0; i < box.length; i++) {
    const key = box.key(i);
    if (!key?.startsWith(KEPT_PREFIX)) continue;
    let at = 0;
    try {
      at = Number((JSON.parse(box.getItem(key) ?? "{}") as { at?: unknown }).at) || 0;
    } catch {
      // Unreadable: it sorts as the oldest and goes first.
    }
    found.push({ key, at });
  }
  return found.sort((a, b) => b.at - a.at);
}

function sweep(box: Box | null, except: readonly string[] = []): void {
  try {
    if (!box) return;
    const keys = Array.from({ length: box.length }, (_, i) => box.key(i));
    for (const key of keys) if (key && isPersonal(key) && !except.includes(key)) box.removeItem(key);
  } catch {
    // Blocked storage holds nothing of ours.
  }
}

/** Forgets every small thing one person left on this device, such as their place in the grocery list. */
export function clearPersonalKeys(box: Box | null = browserBox(), except?: readonly string[]): void {
  sweep(box, except);
  try {
    sweep(window.sessionStorage);
  } catch {
    // Blocked: nothing was kept.
  }
}

/**
 * For a page that is about to go. Screens save where somebody was as the page closes, which would put back what was just
 * cleared, so this clears once more after them.
 */
export function clearPersonalKeysForGood(): void {
  clearPersonalKeys();
  window.addEventListener("pagehide", () => clearPersonalKeys());
}

/**
 * Makes the copy on this device belong to the person who just signed in.
 *
 * - "same": it is theirs already, or it is a quiz nobody has signed in with yet. Nothing changes.
 * - "fresh": it was somebody else's. It is gone from view and this person starts from their own account.
 * - "restored": as "fresh", and what this person had left unsaved here earlier is back.
 *
 * The other person's copy is only kept (out of sight, under their own id) when it holds something their account
 * doesn't have yet, so they lose nothing by signing in again later. Nothing of it is ever shown or uploaded for
 * anybody else.
 */
export function claimDevice(user: string, box: Box | null = browserBox(), now = Date.now()): "same" | "fresh" | "restored" {
  if (!box || !user) return "same";
  const owner = deviceOwner(box);
  if (owner === user) return "same";
  // Nobody's: a quiz that is waiting for whoever signs in stays. Otherwise this person's own kept copy may return.
  if (!owner && (hasPendingQuiz(box) || !box.getItem(KEPT_PREFIX + user))) return "same";
  let outcome: "fresh" | "restored" = "fresh";
  try {
    if (owner) park(box, owner, now);
    const mine = box.getItem(KEPT_PREFIX + user);
    if (mine) {
      box.removeItem(KEPT_PREFIX + user);
      const saved = (JSON.parse(mine) as { saved?: unknown }).saved;
      if (typeof saved === "string" && deviceOwnerOf(saved) === user) {
        box.setItem(STORAGE_KEY, saved);
        outcome = "restored";
      }
    }
    const kept = keptCopies(box);
    kept.forEach(({ key, at }, i) => {
      if (i >= KEPT_MAX || now - at > KEPT_DAYS * 86_400_000) box.removeItem(key);
    });
  } catch {
    // Blocked or corrupt storage: whatever is left, the other person's copy is no longer the one in use.
  }
  return outcome;
}

/** Takes the copy in use out of view. It is kept for its owner only when it holds something their account lacks. */
function park(box: Box, owner: string, now: number) {
  const raw = box.getItem(STORAGE_KEY);
  // First out of view, so a full disk can never leave the other person's copy on screen.
  box.removeItem(STORAGE_KEY);
  clearPersonalKeys(box, visitorsKeys(box));
  if (!raw || !hasUnsaved(raw)) return;
  try {
    box.setItem(KEPT_PREFIX + owner, JSON.stringify({ at: now, saved: raw }));
  } catch {
    // No room: being private comes before being complete.
  }
}

/**
 * For a visitor who is not signed in, on a phone that still holds the copy of an account whose sign-in has ended.
 * What they do next, such as taking the quiz, must be nobody's yet, never filed under that account.
 */
export function releaseDevice(box: Box | null = browserBox(), now = Date.now()): boolean {
  const owner = box ? deviceOwner(box) : null;
  if (!box || !owner) return false;
  try {
    park(box, owner, now);
  } catch {
    // Blocked storage: the caller still starts from nothing.
  }
  return true;
}

/** Whether anybody's unsaved copy is waiting on this phone. */
export function hasKeptCopies(box: Box | null = browserBox()): boolean {
  try {
    return !!box && keptCopies(box).length > 0;
  } catch {
    return false;
  }
}

function deviceOwnerOf(raw: string): string | null {
  try {
    const user = (JSON.parse(raw) as { sync?: { user?: unknown } | null }).sync?.user;
    return typeof user === "string" ? user : null;
  } catch {
    return null;
  }
}

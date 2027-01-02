import { createHash, randomBytes } from "node:crypto";
import { fitRecipes } from "@/lib/logic/recipePlan";
import { cleanName } from "@/lib/household";
import { HOUSEHOLD_NOTICE_VERSION, noticeFor } from "@/lib/householdNotice";
import { householdView, NO_HOUSEHOLD, type HouseholdRows, type HouseholdView } from "@/lib/householdView";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import { setCustomMeals } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { fromEntries, type Entries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { loadLibrary } from "./library";
import { recipeFromRow } from "./recipes";
import { asPerson, asServer, db } from "./supabase";

/** The database is older than migration 119. The app then hides invitations. */
export class NotReady extends Error {}
const MISSING = ["PGRST202", "42883"];

/** Calls one of the household functions as the signed-in person, who the database checks again. */
export async function asMember<T>(token: string, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await asPerson(token).rpc(name, args);
  if (error && MISSING.includes(error.code)) throw new NotReady();
  if (error) throw new Error(`Database ${name} failed: ${error.message}`);
  return data as T;
}

/**
 * Invites or joins. Only the server may, because it is what showed the notice: a browser can't call these two. The
 * database checks the Terms again and stores the agreement in the same step.
 */
export async function shareAs(user: string, action: "invite" | "join", args: { person: string; hash: string } | { name: string; hash: string }, agreed: boolean): Promise<string> {
  const { data, error } = await asServer().rpc(action === "invite" ? "household_invite" : "household_join", {
    p_user: user, p_token_hash: args.hash, ...("person" in args ? { p_person: args.person } : { p_name: args.name }),
    p_agreed: agreed, p_notice_version: HOUSEHOLD_NOTICE_VERSION, p_notice_text: noticeFor(action), p_terms: TERMS_VERSION, p_privacy: PRIVACY_VERSION,
  });
  if (error && MISSING.includes(error.code)) throw new NotReady();
  if (error) throw new Error(`Sharing a household failed: ${error.message}`);
  return data as string;
}

export const newInviteToken = () => randomBytes(24).toString("base64url");
export const isInviteToken = (v: unknown): v is string => typeof v === "string" && /^[\w-]{32}$/.test(v);
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

interface Saved { entries: Entries | null; recipes: Record<string, unknown>[] }

async function savedState(user: string): Promise<AppState | null> {
  const saved = await db<Saved | null>("household_state", { p_user: user });
  if (!saved?.entries) return null;
  const customRecipes = saved.recipes.map(recipeFromRow).filter((recipe) => recipe !== null);
  const state = fromEntries(saved.entries, { ...emptyState(), customRecipes });
  return state.targets ? { ...state, customRecipes: fitRecipes(customRecipes, state.targets) } : state;
}

export async function readHousehold(user: string, token: string, today: string): Promise<HouseholdView> {
  const rows = await asMember<HouseholdRows | null>(token, "my_household");
  if (!rows) return NO_HOUSEHOLD;
  await loadLibrary();
  // Their own list is already on the caller's device, so only a member's plate has to be read for the cook.
  const users = [...new Set([rows.cook, ...rows.members.map((m) => m.user)])].filter((id) => rows.members.length > 0 && !(id === user && rows.cook === user));
  const states = new Map((await Promise.all(users.map(async (id) => [id, await savedState(id)] as const))).filter((entry): entry is [string, AppState] => entry[1] !== null));
  // Nothing below waits, so these recipes are never there while something else is worked out.
  setCustomMeals([...states.values()].flatMap((s) => s.customRecipes));
  try {
    return householdView(user, rows, states, today);
  } finally {
    setCustomMeals([]);
  }
}

/** Whose user a plate belongs to, for somebody in the same household. */
export async function userOf(token: string, who: string): Promise<string | null> {
  const rows = await asMember<HouseholdRows | null>(token, "my_household");
  if (!rows) return null;
  return who === "cook" ? rows.cook : rows.members.find((m) => m.person === who)?.user ?? null;
}

/** The first name of whoever sent an invitation, or null when it can't be used any more. */
export async function invitedBy(token: string): Promise<{ name: string } | null> {
  const user = await db<string | null>("household_invited_by", { p_token_hash: hashToken(token) });
  if (!user) return null;
  return { name: cleanName((await savedState(user))?.household?.me ?? "") };
}

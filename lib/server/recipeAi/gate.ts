import { checkAccess } from "../access";
import type { Access } from "../access";
import type { Account } from "../account";
import { currentConsentDenied, readConsent } from "../consent";
import { recipeAiAllowed, recipeAiEnabled, recipeLinkEnabled, recipeProvider, type RecipeAiKind, type RecipeProviderName } from "../recipeAiConfig";
import { tooManyShared } from "../account";
import { fail, overLimit } from "../request";
import { refuse, startUsageToday } from "./quota";

/** Who is asking, or null when nobody is signed in or the database is down. */
export async function readAccess(): Promise<Access | "unreachable"> {
  try {
    return await checkAccess((user) => {
      void readConsent(user);
      // The count is only needed when a photo provider exists, and only used later for the verified user.
      if (recipeProvider("photo")) startUsageToday(user);
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read the account for recipe import");
    return "unreachable";
  }
}

/** Who may read a recipe from a web page. That is free, so the AI switches and daily caps don't apply to it. */
export async function linkGate(access: Access | "unreachable"): Promise<Response | Account> {
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account) return fail(401, "signed_out");
  const denied = await currentConsentDenied(access.account.user_id);
  if (denied) return denied;
  if (!access.paid) return fail(402, "not_paid");
  if (!recipeLinkEnabled()) return fail(403, "link_disabled");
  if (!recipeAiAllowed(access.account.email)) return fail(403, "not_allowed");
  if (overLimit(`recipe-link|${access.account.user_id}`, 10) || (await tooManyShared("recipe-link", access.account.user_id, 10))) return fail(429, "slow_down");
  return access.account;
}

/** Every rule before a photo, or a web page that needs AI, is read. The daily caps come later, in extractWithinQuota. */
export async function importGate(access: Access | "unreachable", kind: RecipeAiKind, burstName: string = kind): Promise<Response | { account: Account; provider: RecipeProviderName }> {
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account) return fail(401, "signed_out");
  const denied = await currentConsentDenied(access.account.user_id);
  if (denied) return denied;
  if (!access.paid) return fail(402, "not_paid");
  if (!recipeAiEnabled(kind)) return fail(403, `${kind}_disabled`);
  if (!recipeAiAllowed(access.account.email)) return fail(403, "not_allowed");
  if (overLimit(`recipe-ai-${burstName}|${access.account.user_id}`, 5) || (await tooManyShared(`recipe-ai-${burstName}`, access.account.user_id, 5))) return fail(429, "slow_down");
  const provider = recipeProvider(kind);
  if (!provider) return refuse(503, `${kind}_unavailable`, "Photo import is temporarily unavailable.");
  return { account: access.account, provider };
}

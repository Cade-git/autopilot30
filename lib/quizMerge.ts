import { isPlaceholderProfile, hasCompletedQuiz } from "./onboardingGate";
import { hasAllergies, normalizeAllergies, normalizeCustomAllergens } from "./logic/allergens";
import type { AppState } from "./types";

const answerCount = (s: AppState | null): number => {
  if (!s || isPlaceholderProfile(s)) return 0;
  let n = 0;
  if (s.profile) n += 4;
  if (s.targets) n += 2;
  if (s.plan.length > 0) n += 2;
  if (s.foodLikes.length || s.foodDislikes.length) n += 1;
  return n;
};

/**
 * Allergies answered on this device count even when the account's plan wins. Blocking a food too many is a tap
 * to undo; forgetting one is not.
 */
function keepAllergies(account: AppState, device: AppState): AppState {
  if (!hasAllergies(device.personal) || isPlaceholderProfile(device)) return account;
  return {
    ...account,
    personal: {
      ...account.personal,
      allergies: normalizeAllergies([...account.personal.allergies, ...device.personal.allergies]),
      customAllergens: normalizeCustomAllergens([...account.personal.customAllergens, ...device.personal.customAllergens]),
    },
  };
}

/**
 * After Google or email sign-in, keep quiz answers already on this device.
 * A complete account plan wins when both sides are complete. An empty local
 * copy never overwrites a saved account. Placeholder demo/film data is ignored.
 */
export function mergeQuizOnSignIn(local: AppState, remote: AppState | null): AppState {
  const device = isPlaceholderProfile(local) ? { ...local, profile: null, targets: null, plan: [], planId: "" } : local;
  if (!remote) return device;
  const remoteReal = isPlaceholderProfile(remote) ? null : remote;
  if (!remoteReal) return device;

  const localDone = hasCompletedQuiz(device);
  const remoteDone = hasCompletedQuiz(remoteReal);
  if (remoteDone) return keepAllergies({ ...remoteReal, settings: device.settings }, device);
  if (localDone) return device;
  if (answerCount(remoteReal) > answerCount(device)) return keepAllergies({ ...remoteReal, settings: device.settings }, device);
  return device;
}

import { isPlaceholderProfile, hasCompletedQuiz } from "./onboardingGate";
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
  if (remoteDone && localDone) return { ...remoteReal, settings: device.settings };
  if (remoteDone) return { ...remoteReal, settings: device.settings };
  if (localDone) return device;
  if (answerCount(remoteReal) > answerCount(device)) return { ...remoteReal, settings: device.settings };
  return device;
}

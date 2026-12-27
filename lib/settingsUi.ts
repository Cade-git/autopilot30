import { ACCOUNT_DELETION_REASON_LABELS, ACCOUNT_DELETION_REASONS, type AccountDeletionReason } from "./accountDeletion";
import { REFUND_PROMISE } from "./clickwrap";

export const SETTINGS_COPY = {
  inviteTitle: "Invite a friend",
  inviteSubtext: "Share your free plan link.",
  profileGoals: "Profile & Goals",
  nutrition: "Nutrition",
  notifications: "Notifications",
  healthWater: "Health & Water",
  subscriptionRefunds: "Subscription & Refunds",
  support: "Support",
  account: "Account",
  currentWeight: "Current weight",
  goalWeight: "Goal weight",
  pace: "Pace",
  dailyStepGoal: "Daily step goal",
  caloriesProtein: "Calories & protein",
  reviewAdapt: "Review & adapt next month",
  diet: "Diet",
  mealsPerDay: "Meals per day",
  likesDislikes: "Likes & dislikes",
  reminders: "Reminders",
  waterTarget: "Water target",
  workoutStyle: "Workout style",
  plan: "Plan",
  freeBeta: "Free beta",
  refunds: "Refunds & cancellation",
  cardInvoices: "Card and invoices",
  cancelSubscription: "Cancel subscription",
  contactSupport: "Contact support",
  rateApp: "Rate EasyLean",
  terms: "Terms of Use",
  privacy: "Privacy Policy",
  sync: "Sync",
  lastSynced: "Last synced",
  signOut: "Sign out",
  deleteAccount: "Delete account",
  refundPromise: REFUND_PROMISE,
} as const;

export const DELETE_FLOW_COPY = {
  step1Title: "Delete your account?",
  step1Body:
    "This permanently deletes your plan, daily logs, weigh-ins, food preferences and reviews from EasyLean, on every device. This can't be undone.",
  requestCopy: "Request a copy of my data",
  continue: "Continue",
  signOutInstead: "Sign out instead",
  activeSubscription: "You have an active subscription. Cancel it before deleting your account.",
  refundsLink: "Refunds & cancellation",
  step2Title: "Why are you leaving?",
  skip: "Skip",
  step3Title: "Confirm deletion",
  step3Body: "Type DELETE to permanently delete your account.",
  deleteButton: "Delete my account",
  keepAccount: "Keep my account",
  deleteError: "Your account wasn't deleted. Please try again.",
  step4Title: "Your account has been deleted",
  step4Body: "Thanks for trying EasyLean. You're signed out now.",
  backHome: "Back to home",
} as const;

export const DELETE_REASONS: { code: AccountDeletionReason; label: string }[] = ACCOUNT_DELETION_REASONS.map((code) => ({
  code,
  label: ACCOUNT_DELETION_REASON_LABELS[code],
}));

/** Profile & Goals rows. Add future items here without changing the list layout. */
export const PROFILE_GOAL_ROWS = [
  { id: "current-weight", label: SETTINGS_COPY.currentWeight, href: "/settings/goals", icon: "weight" },
  { id: "goal-weight", label: SETTINGS_COPY.goalWeight, href: "/settings/goals", icon: "goal" },
  { id: "pace", label: SETTINGS_COPY.pace, href: "/settings/goals", icon: "pace" },
  { id: "steps", label: SETTINGS_COPY.dailyStepGoal, href: "/settings/goals", icon: "steps" },
  { id: "calories", label: SETTINGS_COPY.caloriesProtein, href: null, icon: "calories" },
  { id: "adapt", label: SETTINGS_COPY.reviewAdapt, href: null, icon: "adapt", action: "adapt" },
] as const;

/** Nutrition rows. Add future items here without changing the list layout. */
export const NUTRITION_ROWS = [
  { id: "diet", label: SETTINGS_COPY.diet, href: "/settings/diet", icon: "diet" },
  { id: "meals", label: SETTINGS_COPY.mealsPerDay, href: "/settings/meals", icon: "meals" },
  { id: "likes", label: SETTINGS_COPY.likesDislikes, href: "/settings/likes", icon: "likes" },
] as const;

export function planBadge(paywall: boolean, planInterval: string | null | undefined): string {
  if (!paywall) return "Free";
  if (planInterval === "yearly") return "Yearly";
  if (planInterval === "monthly") return "Monthly";
  return "Plan";
}

export function likesDislikesValue(likes: number, dislikes: number): string {
  return `${likes} like${likes === 1 ? "" : "s"} · ${dislikes} dislike${dislikes === 1 ? "" : "s"}`;
}

export function canConfirmDelete(typed: string): boolean {
  return typed === "DELETE";
}

export function showDeleteSubscriptionWarning(paywall: boolean, subscriptionActive: boolean): boolean {
  return paywall && subscriptionActive;
}

export function subscriptionRows(paywall: boolean): { planValue: string; showManage: boolean; showRefunds: boolean; promise: string | null } {
  if (!paywall) return { planValue: SETTINGS_COPY.freeBeta, showManage: false, showRefunds: false, promise: null };
  return { planValue: "", showManage: true, showRefunds: true, promise: SETTINGS_COPY.refundPromise };
}

export const REVIEW_OPEN_EVENT = "easylean:open-review";

export function requestReviewPrompt(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(REVIEW_OPEN_EVENT));
}

export async function clearDeviceCaches(): Promise<void> {
  try {
    if (typeof caches === "undefined") return;
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  } catch {
    // Private mode or unsupported Cache Storage: local sign-out still continues.
  }
}

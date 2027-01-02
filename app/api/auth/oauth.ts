/** Remembers which plan was chosen while the visitor is at Google. */
export const NEXT_COOKIE = "__Host-easylean_next";

/** Back to the form they left, when Google is cancelled or fails: sign-up stays sign-up, and `next` is kept. */
export function googleProblemPath(signingUp: boolean, next: string | null | undefined): string {
  const params = new URLSearchParams(signingUp ? { mode: "signup", problem: "google" } : { problem: "google" });
  if (next) params.set("next", next);
  return `/login?${params}`;
}

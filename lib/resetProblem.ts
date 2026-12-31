/** What went wrong with "email me a link". Nothing here says whether the address has an account. */
export function resetProblem(code: unknown): string {
  if (code === "slow_down") return "You asked for a link not long ago. Check your inbox and spam folder first, then try again later.";
  if (code === "email_busy" || code === "email_failed") return "We couldn't send the email just now, so no link is on its way. Try again in a few minutes.";
  return "That didn't work just now. Check your connection and try again.";
}

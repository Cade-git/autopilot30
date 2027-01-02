/**
 * Where the link at the top of the account page goes, and what it says.
 * Somebody who came from Settings goes back to Settings, the way a back button does. Anybody else with a plan
 * goes to it, and somebody without one goes to the plans.
 */
export function backLink(toPlan: boolean, fromSettings: boolean): { href: string; label: string } {
  if (!toPlan) return { href: "/#price", label: "See the plans" };
  return fromSettings ? { href: "/settings", label: "Settings" } : { href: "/today", label: "Back to my plan" };
}

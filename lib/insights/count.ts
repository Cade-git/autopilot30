import type { Step } from "./funnel";

/**
 * How the screens count a step or report a fault. The counting code is fetched here, and the build leaves it out while
 * NEXT_PUBLIC_INSIGHTS_ENABLED isn't "true", so the check has to stay written out in each of these. Neither ever throws.
 */
export async function countStep(step: Step, options?: { leaving?: boolean }): Promise<void> {
  if (process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true") await import("./funnel").then((m) => m.countStep(step, options), () => {});
}

export async function reportError(error: unknown): Promise<void> {
  if (process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true") await import("./report").then((m) => m.reportError(error), () => {});
}

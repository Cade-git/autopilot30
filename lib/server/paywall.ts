import { isPaywallEnabled } from "@/lib/flags";

let warned = false;
const read = (value: string | undefined): boolean | null => {
  const v = value?.trim().toLowerCase();
  return v === "true" || v === "1" ? true : v === "false" || v === "0" ? false : null;
};

/**
 * Whether the server holds people to a paid subscription.
 *
 * `NEXT_PUBLIC_PAYWALL_ENABLED` is written into the code when the app is built, and the screens follow it. The
 * server-only `PAYWALL_ENABLED` is read when a request comes in:
 *
 * - not set: the build's setting holds, exactly as before.
 * - "false": the server lets every signed-in account in at once, without a new build. A switch-off for launch day.
 * - "true" while the build says off: NOT enforced, and said loudly in the log. The screens of that build have no
 *   way to pay, so enforcing it would lock everybody out of the app. Turning the paywall on takes a build.
 */
export function paywallEnforced(): boolean {
  // Brackets: a plain `process.env.NAME` may be swapped for its value at build time.
  const server = read(process.env["PAYWALL_ENABLED"]);
  const build = isPaywallEnabled();
  if (server === null || server === build) return build;
  if (!warned) {
    warned = true;
    console.error(server
      ? "PAYWALL_ENABLED is on, but this build was made with NEXT_PUBLIC_PAYWALL_ENABLED off, so its screens cannot take a payment. The paywall stays OFF until the app is built with both on."
      : "PAYWALL_ENABLED is off while this build was made with NEXT_PUBLIC_PAYWALL_ENABLED on. The server lets every signed-in account in.");
  }
  return false;
}

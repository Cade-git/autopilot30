import { BrandMark } from "@/components/ui/BrandMark";
import { APP_NAME } from "@/lib/config";

/**
 * The page behind sign-in, reset and agree. The card hangs from one place near the top, so its mark and title stay put
 * when the form under them changes (sign in, forgot password). On a short screen it starts at the top. Sign-up is
 * taller than a phone, so below a wide screen it is simply centred.
 */
export const AUTH_MAIN =
  "flex min-h-dvh flex-col justify-start overflow-x-clip px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] [@media(min-height:740px)]:pt-[max(1rem,env(safe-area-inset-top),min(10dvh,6rem))] max-lg:has-[[data-auth=signup]]:justify-center max-lg:has-[[data-auth=signup]]:!pt-[max(1rem,env(safe-area-inset-top))]";
/** One column on a phone, a card from a tablet up. Sign-up on a wide screen is two columns, so it gets a wider card. */
export const AUTH_CARD =
  "mx-auto w-full max-w-[400px] md:max-w-[448px] md:rounded-card md:border md:border-line md:bg-surface md:p-8 md:shadow-card lg:has-[[data-auth=signup]]:max-w-[880px]";
/** The title of these screens. A little smaller on the narrowest phones, so a long one takes fewer lines. */
export const AUTH_TITLE = "title-large text-balance max-[359px]:text-2xl max-[359px]:leading-[30px]";
/** A main button that cannot be pressed yet: quiet, and still readable. */
export const QUIET_DISABLED = "disabled:!bg-inset disabled:bg-none disabled:!text-muted";
/**
 * How the agreement sentence is laid out on these screens, from outside the shared component. Layout only, not a word
 * changes: the two links flow in the sentence like any other words (so no word is left alone on a line and no gap opens
 * before the comma), each link keeps a 44px-tall hit area, and the box is 24px.
 */
export const CLICKWRAP_FLOW =
  "[&_a]:inline [&_a]:px-0 [&_a]:py-[13px] [&_a]:align-baseline [&_a]:leading-5 [&_input]:-mt-0.5 [&_input]:size-6 [&_span_span]:whitespace-normal";

/** Which form the sign-in page opens on. A checkout always starts with a new account; "Ask for a new link" opens the form that emails one. */
export function startMode(mode: unknown, hasNext: boolean): "signin" | "signup" | "forgot" {
  if (mode === "signup" || hasNext) return "signup";
  return mode === "forgot" ? "forgot" : "signin";
}

/** The mark and the name, above the title of every account screen. */
export function AuthBrand() {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <BrandMark className="size-10 rounded-xs" />
      <span className="font-serif text-xl font-medium tracking-[-0.04em] text-ink">{APP_NAME}</span>
    </div>
  );
}

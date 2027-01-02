import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { APP_NAME } from "@/lib/config";

/**
 * The page behind sign-in, reset and agree. On a phone the card hangs from one place near the top, so its mark and
 * title stay put when the form under them changes (sign in, forgot password); on a short screen it starts at the top.
 * Sign-up is taller than a phone, so it is simply centred. From a tablet up every card is centred in the screen.
 * Sign in, forgot password and "link sent" swap inside one card there, so that card keeps one height (AUTH_SWAP_H)
 * and is placed where a card of that height sits centred: the title does not move between the three.
 */
export const AUTH_MAIN =
  "flex min-h-dvh flex-col justify-start overflow-x-clip px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] [@media(max-height:600px)]:pt-[max(0.5rem,env(safe-area-inset-top))] [@media(min-height:740px)]:pt-[max(1rem,env(safe-area-inset-top),min(10dvh,6rem))] has-[[data-auth=signup]]:justify-center has-[[data-auth=signup]]:!pt-[max(1rem,env(safe-area-inset-top))] md:justify-center md:!pt-4 md:has-[[data-auth=signin]]:justify-start md:has-[[data-auth=forgot]]:justify-start md:has-[[data-auth=signin]]:!pt-[max(1rem,calc((100dvh-640px)/2))] md:has-[[data-auth=forgot]]:!pt-[max(1rem,calc((100dvh-640px)/2))]";
/** One column on a phone, a card from a tablet up. Sign-up on a wide screen is two columns, so it gets a wider card. */
export const AUTH_CARD =
  "mx-auto w-full max-w-[400px] md:max-w-[448px] md:rounded-card md:border md:border-line md:bg-surface md:p-8 md:shadow-card md:has-[[data-auth=signin]]:min-h-[640px] md:has-[[data-auth=forgot]]:min-h-[640px] lg:has-[[data-auth=signup]]:max-w-[880px]";
/** The height the sign-in card keeps from a tablet up, in px. The two class lists above spell it out, because Tailwind reads whole class names. */
export const AUTH_SWAP_H = 640;
/** The title of these screens. A little smaller on the narrowest phones, so a long one takes fewer lines. */
export const AUTH_TITLE = "title-large text-balance max-[359px]:text-2xl max-[359px]:leading-[30px]";
/**
 * How the agreement sentence is laid out on these screens, from outside the shared component. Layout only, not a word
 * changes: the two links flow in the sentence like any other words (so no word is left alone on a line and no gap opens
 * before the comma), each link keeps a 44px-tall hit area, and the box is 24px.
 */
export const CLICKWRAP_FLOW =
  "[&_a]:inline [&_a]:px-0 [&_a]:py-[13px] [&_a]:align-baseline [&_a]:leading-5 [&_input]:-mt-0.5 [&_input]:size-6 [&_span_span]:whitespace-normal";

/** The agreement on its own screen has the room: 15px words on a 22px line on a phone. Layout only, not a word changes. */
export const CLICKWRAP_ROOMY = "max-md:[&_label]:text-body-sm max-md:[&_label>span]:leading-[22px] max-md:[&_a]:leading-[22px]";

/** A message that something went wrong, in the forms' one error style. The mark says it is a problem, so colour is not the only sign. */
export function Problem({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    // The mark has its own column, so every line of the words starts at one edge. Under 390px the words wrap under the
    // mark instead, so a long message does not take a line more.
    <p role="alert" className={`text-sm leading-5 text-streak-dark min-[390px]:flex min-[390px]:items-start min-[390px]:gap-1.5 ${className}`}>
      <CircleAlert size={18} strokeWidth={1.75} className="inline-block shrink-0 align-[-4px] max-[389px]:mr-1.5 min-[390px]:mt-px" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** Which form the sign-in page opens on. A checkout always starts with a new account; "Ask for a new link" opens the form that emails one. */
export function startMode(mode: unknown, hasNext: boolean): "signin" | "signup" | "forgot" {
  if (mode === "signup" || hasNext) return "signup";
  return mode === "forgot" ? "forgot" : "signin";
}

/** The mark and the name, above the title of every account screen. */
export function AuthBrand() {
  return (
    <div className="mb-3 flex items-center gap-2.5 [@media(max-height:600px)]:mb-2">
      <BrandMark className="size-10 rounded-xs [@media(max-height:600px)]:size-8" />
      <span className="font-serif text-xl font-medium tracking-[-0.04em] text-ink">{APP_NAME}</span>
    </div>
  );
}

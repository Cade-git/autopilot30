import type { ReactNode } from "react";
import { GoogleGIcon } from "./GoogleGIcon";

/** Light-theme Google Identity button: white fill, #747775 stroke, 12px logo gap, 52px tall. */
export const googleButtonClass =
  "inline-flex min-h-[52px] w-full items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-3 text-[15px] font-medium leading-none text-[#1F1F1F] transition-colors duration-150 hover:bg-[#F8F9FA] active:bg-[#F1F3F4] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#007aff]";

export function GoogleButton({
  href,
  disabled = false,
  children = "Continue with Google",
  onLeave,
}: {
  href?: string;
  disabled?: boolean;
  children?: ReactNode;
  /** Runs as the link is pressed, before the page goes. */
  onLeave?: () => void;
}) {
  const inner = (
    <>
      <GoogleGIcon />
      <span>{children}</span>
    </>
  );

  if (disabled || !href) {
    return (
      <span className={`${googleButtonClass} pointer-events-none opacity-60`} aria-disabled="true">
        {inner}
      </span>
    );
  }

  return (
    <a href={href} className={googleButtonClass} onClick={onLeave}>
      {inner}
    </a>
  );
}

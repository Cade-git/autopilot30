import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary: "bg-action text-white font-bold shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)] active:bg-action-dark disabled:bg-disabled disabled:shadow-none",
  outline: "border border-action/40 bg-white font-semibold text-action active:bg-brand-tint",
  neutral: "border border-line bg-gradient-to-b from-white to-canvas font-semibold text-ink shadow-soft active:to-inset disabled:text-dot",
  amber: "border border-streak bg-white font-semibold text-streak-dark active:bg-streak-tint disabled:border-line disabled:text-muted",
};
const SIZES = { lg: "min-h-[52px] w-full px-5 text-base", md: "min-h-11 px-4 text-sm" };

export function buttonClass(variant: keyof typeof VARIANTS = "primary", size: keyof typeof SIZES = "lg") {
  return `inline-flex items-center justify-center gap-2 rounded-full transition-[background-color,transform] active:scale-[0.985] duration-150 ${VARIANTS[variant]} ${SIZES[size]}`;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

export function Button({ variant, size, className = "", type = "button", ...rest }: Props) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

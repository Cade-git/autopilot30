import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary: "btn-action font-semibold disabled:bg-disabled disabled:shadow-none",
  outline: "btn-sheen border border-line bg-surface font-semibold text-action",
  neutral: "btn-sheen border border-line bg-surface font-semibold text-ink disabled:text-muted",
  amber: "border border-streak bg-surface font-semibold text-streak-dark active:bg-streak-tint disabled:border-line disabled:text-muted",
};
const SIZES = { lg: "min-h-[52px] w-full px-5 text-[17px]", md: "min-h-11 px-4 text-[15px]" };

export function buttonClass(variant: keyof typeof VARIANTS = "primary", size: keyof typeof SIZES = "lg") {
  return `press inline-flex items-center justify-center gap-2 rounded-full ${VARIANTS[variant]} ${SIZES[size]}`;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

export function Button({ variant, size, className = "", type = "button", ...rest }: Props) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

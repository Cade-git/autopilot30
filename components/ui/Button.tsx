import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary: "bg-brand text-white font-bold active:bg-brand-dark disabled:bg-disabled",
  outline: "border border-brand bg-white font-semibold text-brand-dark active:bg-brand-tint",
  neutral: "border border-line bg-white font-medium text-ink active:bg-slate-100 disabled:text-slate-400",
  amber: "border border-streak bg-white font-semibold text-streak-dark active:bg-streak-tint disabled:border-line disabled:text-muted",
};
const SIZES = { lg: "min-h-[52px] w-full px-5 text-base", md: "min-h-11 px-4 text-sm" };

export function buttonClass(variant: keyof typeof VARIANTS = "primary", size: keyof typeof SIZES = "lg") {
  return `inline-flex items-center justify-center gap-2 rounded-control transition-colors duration-150 ${VARIANTS[variant]} ${SIZES[size]}`;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

export function Button({ variant, size, className = "", type = "button", ...rest }: Props) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

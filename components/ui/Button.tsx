import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary: "btn-action font-bold disabled:bg-inset disabled:bg-none disabled:text-muted disabled:shadow-none",
  outline: "btn-sheen border border-line bg-surface font-semibold text-action disabled:bg-inset disabled:bg-none disabled:text-muted disabled:shadow-none",
  neutral: "btn-sheen border border-line bg-surface font-semibold text-ink disabled:text-dot",
  amber: "border border-streak bg-surface font-semibold text-streak-dark active:bg-streak-tint disabled:border-line disabled:text-muted",
};
const SIZES = { lg: "min-h-[52px] w-full px-5 text-base", md: "min-h-11 px-4 text-sm" };

export function buttonClass(variant: keyof typeof VARIANTS = "primary", size: keyof typeof SIZES = "lg") {
  return `inline-flex items-center justify-center gap-2 rounded-full transition-[background-color,transform,box-shadow] duration-150 active:scale-[0.978] ${VARIANTS[variant]} ${SIZES[size]}`;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

export function Button({ variant, size, className = "", type = "button", ...rest }: Props) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

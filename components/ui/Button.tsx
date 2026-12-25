import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary: "bg-action text-white font-bold glass-blue active:bg-action-dark disabled:bg-disabled disabled:shadow-none",
  outline: "glass font-semibold text-action",
  neutral: "glass font-semibold text-ink disabled:text-dot",
  amber: "glass font-semibold text-streak-dark disabled:text-muted",
};
const SIZES = { lg: "min-h-[52px] w-full px-5 text-base", md: "min-h-11 px-4 text-sm" };

export function buttonClass(variant: keyof typeof VARIANTS = "primary", size: keyof typeof SIZES = "lg") {
  return `inline-flex items-center justify-center gap-2 press rounded-full ${VARIANTS[variant]} ${SIZES[size]}`;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

export function Button({ variant, size, className = "", type = "button", ...rest }: Props) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

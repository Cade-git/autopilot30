import type { HTMLAttributes } from "react";

export function Card({ className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`surface-card rounded-card p-4 ${className}`} {...rest} />;
}

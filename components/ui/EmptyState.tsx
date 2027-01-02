import type { ReactNode } from "react";
import { Card } from "./Card";

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center px-5 py-6 text-center">
      {icon && (
        <span className="mb-2.5 grid size-11 place-items-center rounded-full bg-pale text-action" aria-hidden>
          {icon}
        </span>
      )}
      <h2 className="card-title font-sans">{title}</h2>
      <p className="mt-1.5 max-w-[28ch] text-sm leading-snug text-muted">{body}</p>
      {action && <div className="mt-4 w-full max-w-xs">{action}</div>}
    </Card>
  );
}

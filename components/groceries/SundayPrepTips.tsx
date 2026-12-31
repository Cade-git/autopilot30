"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/Card";

export function SundayPrepTips({ tips }: { tips: string[] }) {
  const [open, setOpen] = useState(false);
  if (!tips.length) return null;
  return (
    <Card className="!py-2">
      <h2 className="card-title grid min-h-11">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
        >
          Sunday Prep Tips
          <ChevronDown size={18} strokeWidth={1.75} className={`shrink-0 text-muted transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      {open && (
        <ul className="mb-2 list-disc space-y-2 pl-5 text-body-sm text-muted">
          {tips.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      )}
    </Card>
  );
}

"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/Card";

export function SundayPrepTips({ tips }: { tips: string[] }) {
  const [open, setOpen] = useState(false);
  if (!tips.length) return null;
  return (
    <Card className="cv-section !py-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
      >
        <span className="text-sm font-semibold">Sunday Prep Tips</span>
        <ChevronDown size={18} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <ul className="mb-2 list-disc space-y-1.5 pl-5 text-sm text-muted">
          {tips.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      )}
    </Card>
  );
}

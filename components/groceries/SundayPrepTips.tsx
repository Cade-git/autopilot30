"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/Card";

export function SundayPrepTips({ tips }: { tips: string[] }) {
  const [open, setOpen] = useState(false);
  if (!tips.length) return null;
  return (
    <Card className="!py-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
      >
        <span className="text-[17px] font-semibold tracking-[-0.015em]">Sunday Prep Tips</span>
        <ChevronDown size={18} strokeWidth={1.75} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <ul className="mb-2 list-disc space-y-2 pl-5 text-[15px] leading-[1.45] text-muted">
          {tips.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      )}
    </Card>
  );
}

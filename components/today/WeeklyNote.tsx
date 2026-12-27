import { X } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";

export function WeeklyNote({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <Card className="flex items-start gap-2 rounded-[22px]">
      <div className="min-w-0 flex-1" role="status">
        <p className="font-semibold leading-snug">{text}</p>
        <Link href="/numbers" className="inline-flex min-h-11 items-center text-sm font-semibold text-action">Why these numbers</Link>
      </div>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full text-muted">
        <X size={20} aria-hidden />
      </button>
    </Card>
  );
}

import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";

interface Props {
  step: number;
  total: number;
  title: string;
  valid: boolean;
  onBack: () => void;
  onContinue: () => void;
  children: ReactNode;
}

export function QuizStep({ step, total, title, valid, onBack, onContinue, children }: Props) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onContinue();
      }}
      className="mx-auto flex min-h-dvh max-w-md flex-col px-4 sm:min-h-0 sm:pt-10 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]"
    >
      <div className="flex min-h-14 items-center justify-between">
        <button type="button" onClick={onBack} aria-label="Back" className="-ml-3 grid size-11 place-items-center"><ArrowLeft size={22} aria-hidden /></button>
        <span className="text-sm text-muted">Step {step} of {total}</span>
      </div>
      <ProgressBar value={step} max={total} label={`Step ${step} of ${total}`} />
      <div key={step} className="flex-1 animate-fade py-8">
        <h1 className="screen-title mb-5">{title}</h1>
        {children}
      </div>
      <Button type="submit" disabled={!valid}>Continue</Button>
    </form>
  );
}

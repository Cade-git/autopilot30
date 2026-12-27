import { Button } from "@/components/ui/Button";

export function ResetButton({ hasMissedDays, onReset }: { hasMissedDays: boolean; onReset: () => void }) {
  if (!hasMissedDays) {
    return (
      <p className="flex min-h-11 items-center justify-center rounded-full bg-inset px-4 text-center text-sm font-semibold text-muted">
        You're all caught up
      </p>
    );
  }
  return (
    <Button variant="amber" className="!px-2 !text-[15px]" onClick={onReset}>
      Missed a Day? Tap to Reset Without Guilt
    </Button>
  );
}

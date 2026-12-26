import { Button } from "@/components/ui/Button";

export function ResetButton({ hasMissedDays, onReset }: { hasMissedDays: boolean; onReset: () => void }) {
  return (
    <Button variant="amber" className="!px-2 !text-[15px]" disabled={!hasMissedDays} onClick={onReset}>
      {hasMissedDays ? "Missed a Day? Tap to Reset Without Guilt" : "You're all caught up"}
    </Button>
  );
}

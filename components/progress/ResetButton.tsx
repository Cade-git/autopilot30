import { Button } from "@/components/ui/Button";

export function ResetButton({ hasMissedDays, onReset }: { hasMissedDays: boolean; onReset: () => void }) {
  // Nothing to reset is nothing to show. A grey pill here read as a button that was switched off.
  if (!hasMissedDays) return null;
  return (
    <Button variant="amber" className="text-balance !px-3 !text-body-sm" onClick={onReset}>
      Missed a Day? Tap to Reset Without Guilt
    </Button>
  );
}

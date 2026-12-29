import { whyThisTarget } from "@/lib/calorieWhy";

type Props = { targets: Parameters<typeof whyThisTarget>[0]; profile: Parameters<typeof whyThisTarget>[1]; className?: string };

/** The calorie target in one plain sentence or three, closed until somebody asks. */
export function WhyThisNumber({ targets, profile, className = "" }: Props) {
  return (
    <details className={`text-sm text-muted ${className}`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center font-semibold text-action [&::-webkit-details-marker]:hidden">Why this number?</summary>
      <div className="space-y-2 rounded-control bg-inset p-3">
        <p>{whyThisTarget(targets, profile)}</p>
        <p>Estimated with the Mifflin-St Jeor formula, your activity level, and safe calorie floors. This is an estimate, not medical advice.</p>
      </div>
    </details>
  );
}

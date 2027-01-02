/** Owner-approved workout safety note. Presentation only. */
export const WORKOUT_SAFETY_NOTE =
  "Stop if you feel pain, dizziness, or shortness of breath. Workouts are optional.";

export function WorkoutSafetyNote({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[13px] leading-5 text-muted ${className}`.trim()}>{WORKOUT_SAFETY_NOTE}</p>
  );
}

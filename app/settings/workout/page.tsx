"use client";

import { SettingsSubpage } from "@/components/settings/SettingsSubpage";
import { WORKOUT_MODE_LABELS, WORKOUT_MODES } from "@/lib/logic/workouts";
import { useApp } from "@/lib/store";

export default function WorkoutPage() {
  return (
    <SettingsSubpage title="Workout style">
      {(state) => <Workout mode={state.workoutMode} />}
    </SettingsSubpage>
  );
}

function Workout({ mode }: { mode: (typeof WORKOUT_MODES)[number] }) {
  const app = useApp();
  return (
    <div className="grid grid-cols-2 gap-2">
      {WORKOUT_MODES.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={mode === id}
          onClick={() => app.setWorkoutMode(id)}
          className={`min-h-11 min-w-11 rounded-full px-3 text-[13px] font-semibold ${mode === id ? "bg-pale text-link" : "btn-sheen border border-line text-ink"}`}
        >
          {WORKOUT_MODE_LABELS[id]}
        </button>
      ))}
    </div>
  );
}

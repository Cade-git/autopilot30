/** Optional guided workouts. Completing one never affects streak or day completion. */

import { addDays } from "../dates";

export const WORKOUT_MODES = ["home", "dumbbells", "gym", "quick10"] as const;
export type WorkoutMode = (typeof WORKOUT_MODES)[number];

export const WORKOUT_MODE_LABELS: Record<WorkoutMode, string> = {
  home: "At-Home (No Equipment)",
  dumbbells: "Dumbbells",
  gym: "Full Gym",
  quick10: "Quick 10-Min Walk/Core",
};

export interface GuidedMove {
  id: string;
  name: string;
  cue: string;
  sets: number;
  reps?: string;
  durationSec?: number;
  restSec: number;
}

export interface GuidedRoutine {
  id: string;
  mode: WorkoutMode;
  title: string;
  durationMin: number;
  warmup: string;
  estKcal: number;
  moves: GuidedMove[];
}

export interface WorkoutLog {
  id: string;
  date: string;
  mode: WorkoutMode;
  title: string;
  durationSec: number;
  completedSets: number;
  estKcal: number;
}

export interface WorkoutStats {
  weekCount: number;
  streak: number;
  recent: WorkoutLog[];
  freshStart: boolean;
}

export function isWorkoutMode(v: unknown): v is WorkoutMode {
  return typeof v === "string" && (WORKOUT_MODES as readonly string[]).includes(v);
}

export function normalizeWorkoutMode(v: unknown): WorkoutMode {
  return isWorkoutMode(v) ? v : "home";
}

export function cloneRoutine(routine: GuidedRoutine): GuidedRoutine {
  return { ...routine, moves: routine.moves.map((m) => ({ ...m })) };
}

export function moveTargetLabel(move: GuidedMove): string {
  if (move.durationSec) {
    const sets = move.sets > 1 ? `${move.sets} × ` : "";
    return `${sets}${move.durationSec}s`;
  }
  return `${move.sets} × ${move.reps ?? ""}`.trim();
}

export function totalSets(routine: GuidedRoutine): number {
  return routine.moves.reduce((sum, m) => sum + m.sets, 0);
}

export function isWorkoutLog(v: unknown): v is WorkoutLog {
  if (typeof v !== "object" || v === null) return false;
  const row = v as Record<string, unknown>;
  return (
    typeof row.id === "string" && row.id.length > 0 && row.id.length <= 80 &&
    typeof row.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
    isWorkoutMode(row.mode) &&
    typeof row.title === "string" && row.title.length > 0 && row.title.length <= 80 &&
    Number.isInteger(row.durationSec) && (row.durationSec as number) >= 0 && (row.durationSec as number) <= 7200 &&
    Number.isInteger(row.completedSets) && (row.completedSets as number) >= 0 && (row.completedSets as number) <= 80 &&
    Number.isInteger(row.estKcal) && (row.estKcal as number) >= 0 && (row.estKcal as number) <= 2000
  );
}

export function normalizeWorkoutLogs(v: unknown): WorkoutLog[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isWorkoutLog).slice(-80);
}

export function isWorkoutLogList(v: unknown): boolean {
  return Array.isArray(v) && v.length <= 80 && v.every(isWorkoutLog);
}

export function makeWorkoutLog(input: Omit<WorkoutLog, "id"> & { id?: string }): WorkoutLog {
  return {
    id: input.id ?? `w-${input.date}-${Math.random().toString(36).slice(2, 8)}`,
    date: input.date,
    mode: normalizeWorkoutMode(input.mode),
    title: input.title.slice(0, 80),
    durationSec: Math.max(0, Math.round(input.durationSec)),
    completedSets: Math.max(0, Math.round(input.completedSets)),
    estKcal: Math.max(0, Math.round(input.estKcal)),
  };
}

/** Stable id so a same-day quick mark replaces itself instead of stacking. */
export function quickWorkoutLogId(date: string): string {
  return `quick-${date}`;
}

export function isQuickWorkoutLog(log: Pick<WorkoutLog, "id" | "date">): boolean {
  return log.id === quickWorkoutLogId(log.date);
}

export function makeQuickWorkoutLog(date: string, routine: GuidedRoutine): WorkoutLog {
  return makeWorkoutLog({
    id: quickWorkoutLogId(date),
    date,
    mode: routine.mode,
    title: routine.title,
    durationSec: routine.durationMin * 60,
    completedSets: totalSets(routine),
    estKcal: routine.estKcal,
  });
}

/** Insert or replace today's quick-marked session. A real Save & Finish log for the day is left alone. */
export function upsertQuickWorkoutLog(logs: readonly WorkoutLog[], date: string, routine: GuidedRoutine): WorkoutLog[] {
  if (logs.some((log) => log.date === date && !isQuickWorkoutLog(log))) {
    return normalizeWorkoutLogs([...logs]);
  }
  const next = makeQuickWorkoutLog(date, routine);
  return normalizeWorkoutLogs([...logs.filter((log) => log.id !== next.id), next]);
}

export function removeQuickWorkoutLog(logs: readonly WorkoutLog[], date: string): WorkoutLog[] {
  const id = quickWorkoutLogId(date);
  return logs.filter((log) => log.id !== id);
}

/** Save & Finish replaces a same-day quick mark so one workout never counts twice. */
export function appendWorkoutLog(logs: readonly WorkoutLog[], entry: Omit<WorkoutLog, "id"> & { id?: string }): WorkoutLog[] {
  const next = makeWorkoutLog(entry);
  return normalizeWorkoutLogs([
    ...logs.filter((log) => !(log.date === next.date && isQuickWorkoutLog(log))),
    next,
  ]);
}

export function workoutStats(logs: readonly WorkoutLog[], today: string): WorkoutStats {
  const weekStart = addDays(today, -6);
  const week = logs.filter((l) => l.date >= weekStart && l.date <= today);
  const dates = new Set(logs.filter((l) => l.date <= today).map((l) => l.date));
  let streak = 0;
  let date = dates.has(today) ? today : addDays(today, -1);
  while (dates.has(date) && streak < 60) {
    streak++;
    date = addDays(date, -1);
  }
  const recent = [...logs].filter((l) => l.date <= today).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 5);
  return { weekCount: week.length, streak, recent, freshStart: logs.length === 0 };
}

export function estimateSessionKcal(routine: GuidedRoutine, completedSets: number, durationSec: number): number {
  const setRatio = totalSets(routine) > 0 ? Math.min(1, completedSets / totalSets(routine)) : 0;
  const timeRatio = routine.durationMin > 0 ? Math.min(1, Math.max(0.55, durationSec / (routine.durationMin * 60))) : 1;
  return Math.max(0, Math.round(routine.estKcal * Math.max(setRatio, 0.35) * timeRatio));
}

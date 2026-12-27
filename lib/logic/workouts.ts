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

const MOVE_POOLS: Record<WorkoutMode, GuidedMove[]> = {
  home: [
    { id: "pushup", name: "Push-ups", cue: "Hands under shoulders, body in one line. Knees are fine.", sets: 3, reps: "8–12", restSec: 40 },
    { id: "pike", name: "Pike push-ups", cue: "Hips high, lower the crown of the head toward the floor.", sets: 3, reps: "6–8", restSec: 40 },
    { id: "squat", name: "Bodyweight squats", cue: "Sit the hips back, knees track over the toes.", sets: 3, reps: "12", restSec: 40 },
    { id: "lunge", name: "Reverse lunges", cue: "Step back softly and keep the front heel planted.", sets: 3, reps: "8 / side", restSec: 40 },
    { id: "bridge", name: "Glute bridges", cue: "Drive through the heels and pause at the top.", sets: 3, reps: "12", restSec: 35 },
    { id: "plank", name: "Forearm plank", cue: "Ribs down, squeeze glutes, breathe steadily.", sets: 3, durationSec: 30, restSec: 30 },
    { id: "deadbug", name: "Dead bugs", cue: "Low back stays heavy on the floor the whole time.", sets: 3, reps: "8 / side", restSec: 30 },
    { id: "superman", name: "Superman holds", cue: "Lift chest and thighs, look at the floor.", sets: 3, durationSec: 20, restSec: 30 },
    { id: "calf", name: "Calf raises", cue: "Rise tall, pause, lower with control.", sets: 3, reps: "15", restSec: 30 },
    { id: "wallsit", name: "Wall sit", cue: "Thighs parallel to the floor, back flat on the wall.", sets: 3, durationSec: 30, restSec: 35 },
    { id: "birddog", name: "Bird dogs", cue: "Reach long, keep hips square to the floor.", sets: 3, reps: "8 / side", restSec: 30 },
    { id: "jack", name: "Step jacks", cue: "Soft feet, easy rhythm, no jumping required.", sets: 3, durationSec: 40, restSec: 20 },
    { id: "climber", name: "Mountain climbers", cue: "Shoulders over wrists, knees drive without bouncing.", sets: 3, durationSec: 40, restSec: 20 },
    { id: "row", name: "Towel rows", cue: "Wrap a towel around a sturdy post and pull the elbows back.", sets: 3, reps: "8", restSec: 40 },
    { id: "sideplank", name: "Side plank", cue: "Stack the hips and keep a straight line from head to feet.", sets: 2, durationSec: 20, restSec: 25 },
  ],
  dumbbells: [
    { id: "goblet", name: "Goblet squat", cue: "Hold the bell at the chest and sit between the heels.", sets: 3, reps: "10", restSec: 50 },
    { id: "rdl", name: "Dumbbell RDL", cue: "Soft knees, hips back, bells close to the legs.", sets: 3, reps: "10", restSec: 50 },
    { id: "floorpress", name: "Dumbbell floor press", cue: "Elbows about 45°, press without bouncing off the floor.", sets: 3, reps: "10", restSec: 50 },
    { id: "row1", name: "One-arm dumbbell row", cue: "Brace on a chair, pull the elbow toward the hip.", sets: 3, reps: "10 / side", restSec: 45 },
    { id: "press", name: "Seated shoulder press", cue: "Ribs down, press the bells overhead without leaning back.", sets: 3, reps: "8", restSec: 50 },
    { id: "lunge-db", name: "Dumbbell reverse lunge", cue: "Bells at the sides, step back with control.", sets: 3, reps: "8 / side", restSec: 45 },
    { id: "curl", name: "Dumbbell curl", cue: "Elbows stay by the ribs, no swinging.", sets: 2, reps: "12", restSec: 35 },
    { id: "tri", name: "Overhead triceps extension", cue: "Keep the upper arms still and lower behind the head.", sets: 2, reps: "12", restSec: 35 },
    { id: "thruster", name: "Dumbbell thruster", cue: "Squat, then drive the bells overhead in one motion.", sets: 3, durationSec: 40, restSec: 25 },
    { id: "farmer", name: "Farmer carry", cue: "Tall posture, short steps, bells heavy but quiet.", sets: 3, durationSec: 40, restSec: 30 },
    { id: "hipthrust", name: "Dumbbell hip thrust", cue: "Bell on the hips, chin tucked, squeeze at the top.", sets: 3, reps: "10", restSec: 45 },
    { id: "renegade", name: "Renegade row", cue: "Plank position, row one bell without twisting the hips.", sets: 3, durationSec: 40, restSec: 25 },
    { id: "deadbug-db", name: "Dead bug with light dumbbell", cue: "Hold a light bell and move slowly.", sets: 2, reps: "8 / side", restSec: 30 },
    { id: "calf-db", name: "Dumbbell calf raise", cue: "Pause at the top, lower through a full range.", sets: 3, reps: "12", restSec: 30 },
  ],
  gym: [
    { id: "legpress", name: "Leg press", cue: "Feet mid-platform, lower until the knees are comfortable.", sets: 3, reps: "10", restSec: 60 },
    { id: "chest", name: "Chest press machine", cue: "Shoulder blades stay on the pad, press without locking hard.", sets: 3, reps: "10", restSec: 55 },
    { id: "cablerow", name: "Seated cable row", cue: "Sit tall, pull to the lower ribs, pause.", sets: 3, reps: "10", restSec: 55 },
    { id: "pulldown", name: "Lat pulldown", cue: "Lead with the elbows, avoid leaning way back.", sets: 3, reps: "10", restSec: 55 },
    { id: "incline", name: "Incline dumbbell press", cue: "Lower with control, press up and slightly in.", sets: 3, reps: "8", restSec: 55 },
    { id: "cs-row", name: "Chest-supported row", cue: "Chest stays on the pad, squeeze the shoulder blades.", sets: 3, reps: "10", restSec: 50 },
    { id: "arnold", name: "Arnold press", cue: "Rotate the palms as you press, no shrugging.", sets: 3, reps: "8", restSec: 50 },
    { id: "facepull", name: "Face pull", cue: "Pull toward the eyes, thumbs finish by the ears.", sets: 3, reps: "12", restSec: 40 },
    { id: "goblet-g", name: "Goblet squat", cue: "Use a dumbbell or kettlebell and keep the chest tall.", sets: 3, reps: "10", restSec: 50 },
    { id: "rdl-g", name: "Dumbbell Romanian deadlift", cue: "Hinge at the hips, bells close, back long.", sets: 3, reps: "10", restSec: 50 },
    { id: "walklunge", name: "Walking lunges", cue: "Long enough step to keep the front knee stacked.", sets: 3, reps: "8 / side", restSec: 45 },
    { id: "pallof", name: "Pallof press", cue: "Resist rotation as you press the cable straight out.", sets: 3, reps: "8 / side", restSec: 35 },
    { id: "crunch", name: "Cable crunch", cue: "Round through the ribs, hips stay quiet.", sets: 2, reps: "12", restSec: 35 },
    { id: "bike", name: "Bike warm-up", cue: "Easy pace, nasal breathing if you can.", sets: 1, durationSec: 180, restSec: 20 },
  ],
  quick10: [
    { id: "walk", name: "Brisk walk or march", cue: "Easy conversation pace, arms swinging.", sets: 1, durationSec: 180, restSec: 15 },
    { id: "march", name: "High knees or marching", cue: "Stand tall, land softly.", sets: 2, durationSec: 40, restSec: 20 },
    { id: "deadbug-q", name: "Dead bugs", cue: "Exhale as the opposite arm and leg reach.", sets: 2, reps: "8 / side", restSec: 20 },
    { id: "bridge-q", name: "Glute bridges", cue: "Pause and squeeze at the top.", sets: 2, reps: "12", restSec: 20 },
    { id: "plank-q", name: "Forearm plank", cue: "Short, clean hold. Stop if the low back sags.", sets: 2, durationSec: 20, restSec: 20 },
    { id: "jack-q", name: "Step jacks", cue: "Keep it light. This is a warm pulse, not a sprint.", sets: 2, durationSec: 30, restSec: 15 },
    { id: "birddog-q", name: "Bird dogs", cue: "Move slowly and keep the hips level.", sets: 2, reps: "6 / side", restSec: 20 },
    { id: "catcow", name: "Cat-cow", cue: "Match the breath: round on the exhale, open on the inhale.", sets: 1, reps: "8", restSec: 15 },
    { id: "side-q", name: "Side plank", cue: "Drop to a knee if needed and keep the top hip lifted.", sets: 2, durationSec: 15, restSec: 15 },
  ],
};

function pick(mode: WorkoutMode, ids: string[]): GuidedMove[] {
  const pool = MOVE_POOLS[mode];
  return ids.map((id) => {
    const move = pool.find((m) => m.id === id);
    if (!move) throw new Error(`Missing ${mode} move ${id}`);
    return { ...move };
  });
}

export const GUIDED_ROUTINES: Record<WorkoutMode, readonly GuidedRoutine[]> = {
  home: [
    { id: "home-upper", mode: "home", title: "Upper & Core", durationMin: 15, warmup: "Arm circles and shoulder rolls, 45 seconds.", estKcal: 70, moves: pick("home", ["pushup", "pike", "superman", "deadbug", "plank"]) },
    { id: "home-lower", mode: "home", title: "Lower Body", durationMin: 15, warmup: "March in place and hip circles, 45 seconds.", estKcal: 75, moves: pick("home", ["squat", "lunge", "bridge", "calf", "wallsit"]) },
    { id: "home-full", mode: "home", title: "Full-Body Conditioning", durationMin: 15, warmup: "Easy step jacks, 40 seconds.", estKcal: 90, moves: pick("home", ["jack", "squat", "climber", "pushup", "plank"]) },
    { id: "home-mobility", mode: "home", title: "Mobility + Core", durationMin: 15, warmup: "Cat-cow, 8 slow reps.", estKcal: 55, moves: pick("home", ["birddog", "bridge", "deadbug", "sideplank", "plank"]) },
    { id: "home-pushpull", mode: "home", title: "Push/Pull Bodyweight", durationMin: 15, warmup: "Scapular push-ups, 8 reps.", estKcal: 72, moves: pick("home", ["pushup", "pike", "row", "superman", "plank"]) },
    { id: "home-walk", mode: "home", title: "Walk Intervals + Core", durationMin: 15, warmup: "Easy march, 60 seconds.", estKcal: 80, moves: pick("home", ["jack", "squat", "deadbug", "bridge", "plank"]) },
  ],
  dumbbells: [
    { id: "db-upper", mode: "dumbbells", title: "Dumbbell Upper Body", durationMin: 20, warmup: "Arm circles and light halo, 60 seconds.", estKcal: 95, moves: pick("dumbbells", ["floorpress", "row1", "press", "curl", "tri"]) },
    { id: "db-lower", mode: "dumbbells", title: "Dumbbell Lower Body", durationMin: 20, warmup: "Bodyweight squats, 10 easy reps.", estKcal: 110, moves: pick("dumbbells", ["goblet", "rdl", "lunge-db", "calf-db", "farmer"]) },
    { id: "db-pushpull", mode: "dumbbells", title: "Push/Pull Dumbbells", durationMin: 20, warmup: "Band-free arm swings, 45 seconds.", estKcal: 100, moves: pick("dumbbells", ["floorpress", "row1", "press", "curl", "deadbug-db"]) },
    { id: "db-hinge", mode: "dumbbells", title: "Hinge + Core", durationMin: 20, warmup: "Hip hinges with no weight, 8 reps.", estKcal: 105, moves: pick("dumbbells", ["rdl", "hipthrust", "lunge-db", "deadbug-db", "farmer"]) },
    { id: "db-cond", mode: "dumbbells", title: "Dumbbell Conditioning", durationMin: 20, warmup: "March in place, 60 seconds.", estKcal: 120, moves: pick("dumbbells", ["goblet", "thruster", "renegade", "farmer", "deadbug-db"]) },
  ],
  gym: [
    { id: "gym-machines", mode: "gym", title: "Full-Body Machines", durationMin: 20, warmup: "Bike or treadmill, 3 easy minutes.", estKcal: 110, moves: pick("gym", ["legpress", "chest", "cablerow", "pulldown", "crunch"]) },
    { id: "gym-pushpull", mode: "gym", title: "Push/Pull Gym", durationMin: 20, warmup: "Band pull-aparts or arm circles, 45 seconds.", estKcal: 105, moves: pick("gym", ["incline", "cs-row", "arnold", "facepull", "crunch"]) },
    { id: "gym-lower", mode: "gym", title: "Gym Lower Body", durationMin: 20, warmup: "Bodyweight squats, 10 reps.", estKcal: 120, moves: pick("gym", ["legpress", "rdl-g", "walklunge", "goblet-g", "pallof"]) },
    { id: "gym-hinge", mode: "gym", title: "Hinge + Core", durationMin: 20, warmup: "Hip hinges, 8 easy reps.", estKcal: 108, moves: pick("gym", ["rdl-g", "goblet-g", "walklunge", "pallof", "crunch"]) },
    { id: "gym-cond", mode: "gym", title: "Quick Gym Conditioning", durationMin: 20, warmup: "Bike warm-up, 3 minutes.", estKcal: 130, moves: pick("gym", ["bike", "goblet-g", "incline", "cs-row", "pallof"]) },
  ],
  quick10: [
    { id: "q-walk-core", mode: "quick10", title: "Walk + Core", durationMin: 10, warmup: "Easy march, 30 seconds.", estKcal: 45, moves: pick("quick10", ["walk", "deadbug-q", "bridge-q", "plank-q"]) },
    { id: "q-pulse", mode: "quick10", title: "Pulse + Core", durationMin: 10, warmup: "Shoulder rolls, 20 seconds.", estKcal: 50, moves: pick("quick10", ["jack-q", "march", "birddog-q", "side-q"]) },
    { id: "q-reset", mode: "quick10", title: "Reset Walk", durationMin: 10, warmup: "Cat-cow, 6 reps.", estKcal: 40, moves: pick("quick10", ["catcow", "walk", "bridge-q", "plank-q"]) },
    { id: "q-core", mode: "quick10", title: "10-Min Core", durationMin: 10, warmup: "Dead bug rehearsal, 4 slow reps.", estKcal: 42, moves: pick("quick10", ["deadbug-q", "birddog-q", "plank-q", "side-q"]) },
  ],
};

export function isWorkoutMode(v: unknown): v is WorkoutMode {
  return typeof v === "string" && (WORKOUT_MODES as readonly string[]).includes(v);
}

export function normalizeWorkoutMode(v: unknown): WorkoutMode {
  return isWorkoutMode(v) ? v : "home";
}

function clampDay(dayNumber: number): number {
  if (!Number.isFinite(dayNumber)) return 1;
  return Math.min(30, Math.max(1, Math.round(dayNumber)));
}

export function routinesForMode(mode: WorkoutMode): readonly GuidedRoutine[] {
  return GUIDED_ROUTINES[normalizeWorkoutMode(mode)];
}

export function routineForDay(mode: WorkoutMode, dayNumber: number): GuidedRoutine {
  const list = routinesForMode(mode);
  const base = list[(clampDay(dayNumber) - 1) % list.length];
  return { ...base, moves: base.moves.map((m) => ({ ...m })) };
}

export function cloneRoutine(routine: GuidedRoutine): GuidedRoutine {
  return { ...routine, moves: routine.moves.map((m) => ({ ...m })) };
}

/** Cycle to the next unused movement in the same mode. */
export function swapExercise(routine: GuidedRoutine, index: number): GuidedRoutine {
  const current = routine.moves[index];
  if (!current) return cloneRoutine(routine);
  const used = new Set(routine.moves.map((m) => m.id));
  const pool = MOVE_POOLS[routine.mode];
  const start = Math.max(0, pool.findIndex((m) => m.id === current.id));
  for (let step = 1; step <= pool.length; step++) {
    const candidate = pool[(start + step) % pool.length];
    if (!used.has(candidate.id)) {
      const next = cloneRoutine(routine);
      next.moves[index] = { ...candidate };
      return next;
    }
  }
  return cloneRoutine(routine);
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

/** Optional bonus workouts. They never affect streak or day completion. */

export interface WorkoutMove {
  name: string;
  detail: string;
}

export interface BonusWorkoutRoutine {
  id: string;
  title: string;
  durationMin: number;
  equipment: "none" | "gym";
  moves: WorkoutMove[];
}

export const NO_GYM_ROUTINES: readonly BonusWorkoutRoutine[] = [
  {
    id: "upper-core",
    title: "Upper & Core",
    durationMin: 15,
    equipment: "none",
    moves: [
      { name: "Push-ups", detail: "3 × 8–12 (knees OK)" },
      { name: "Pike push-ups", detail: "3 × 6–8" },
      { name: "Superman holds", detail: "3 × 20 seconds" },
      { name: "Dead bugs", detail: "3 × 8 per side" },
      { name: "Forearm plank", detail: "3 × 30 seconds" },
    ],
  },
  {
    id: "lower-body",
    title: "Lower Body",
    durationMin: 15,
    equipment: "none",
    moves: [
      { name: "Bodyweight squats", detail: "3 × 12" },
      { name: "Reverse lunges", detail: "3 × 8 per side" },
      { name: "Glute bridges", detail: "3 × 12" },
      { name: "Calf raises", detail: "3 × 15" },
      { name: "Wall sit", detail: "3 × 30 seconds" },
    ],
  },
  {
    id: "full-body",
    title: "Full-Body Conditioning",
    durationMin: 15,
    equipment: "none",
    moves: [
      { name: "Jumping jacks or step jacks", detail: "40 seconds" },
      { name: "Bodyweight squats", detail: "40 seconds" },
      { name: "Mountain climbers", detail: "40 seconds" },
      { name: "Push-ups", detail: "40 seconds" },
      { name: "Rest", detail: "20 seconds, then repeat for 3 rounds" },
    ],
  },
  {
    id: "mobility-core",
    title: "Mobility + Core",
    durationMin: 15,
    equipment: "none",
    moves: [
      { name: "Cat-cow", detail: "8 slow reps" },
      { name: "World's greatest stretch", detail: "4 per side" },
      { name: "Hip openers", detail: "6 per side" },
      { name: "Bird dogs", detail: "8 per side" },
      { name: "Side plank", detail: "20 seconds per side" },
      { name: "Hollow hold", detail: "3 × 20 seconds" },
    ],
  },
  {
    id: "push-pull",
    title: "Push/Pull Bodyweight",
    durationMin: 15,
    equipment: "none",
    moves: [
      { name: "Push-ups", detail: "3 × 10" },
      { name: "Pike push-ups", detail: "3 × 8" },
      { name: "Table or towel rows", detail: "3 × 8" },
      { name: "Diamond push-ups", detail: "2 × 6–8" },
      { name: "Superman", detail: "3 × 10" },
    ],
  },
  {
    id: "walk-core",
    title: "Walk Intervals + Core",
    durationMin: 15,
    equipment: "none",
    moves: [
      { name: "Brisk walk or march in place", detail: "3 minutes" },
      { name: "High knees or marching", detail: "40 seconds" },
      { name: "Dead bugs", detail: "8 per side" },
      { name: "Glute bridges", detail: "12 reps" },
      { name: "Repeat the circuit", detail: "3 rounds, easy pace" },
    ],
  },
];

export const GYM_ROUTINES: readonly BonusWorkoutRoutine[] = [
  {
    id: "gym-upper",
    title: "Dumbbell Upper Body",
    durationMin: 20,
    equipment: "gym",
    moves: [
      { name: "Dumbbell floor or bench press", detail: "3 × 10" },
      { name: "One-arm dumbbell row", detail: "3 × 10 per side" },
      { name: "Seated dumbbell shoulder press", detail: "3 × 8" },
      { name: "Dumbbell curl", detail: "2 × 12" },
      { name: "Overhead triceps extension", detail: "2 × 12" },
    ],
  },
  {
    id: "gym-lower",
    title: "Dumbbell Lower Body",
    durationMin: 20,
    equipment: "gym",
    moves: [
      { name: "Goblet squat", detail: "3 × 10" },
      { name: "Dumbbell Romanian deadlift", detail: "3 × 10" },
      { name: "Walking lunges", detail: "3 × 8 per side" },
      { name: "Dumbbell calf raise", detail: "3 × 12" },
      { name: "Farmer carry", detail: "3 × 40 meters" },
    ],
  },
  {
    id: "gym-full",
    title: "Full-Body Machines",
    durationMin: 20,
    equipment: "gym",
    moves: [
      { name: "Leg press", detail: "3 × 10" },
      { name: "Chest press machine", detail: "3 × 10" },
      { name: "Seated cable or machine row", detail: "3 × 10" },
      { name: "Lat pulldown", detail: "3 × 10" },
      { name: "Cable crunch or machine crunch", detail: "2 × 12" },
    ],
  },
  {
    id: "gym-push-pull",
    title: "Push/Pull Dumbbells",
    durationMin: 20,
    equipment: "gym",
    moves: [
      { name: "Incline dumbbell press", detail: "3 × 8" },
      { name: "Chest-supported dumbbell row", detail: "3 × 10" },
      { name: "Arnold press", detail: "3 × 8" },
      { name: "Face pull or reverse fly", detail: "3 × 12" },
      { name: "Dumbbell hammer curl", detail: "2 × 10" },
    ],
  },
  {
    id: "gym-hinge-core",
    title: "Hinge + Core",
    durationMin: 20,
    equipment: "gym",
    moves: [
      { name: "Dumbbell deadlift", detail: "3 × 8" },
      { name: "Dumbbell hip thrust", detail: "3 × 10" },
      { name: "Dumbbell reverse lunge", detail: "3 × 8 per side" },
      { name: "Pallof press", detail: "3 × 8 per side" },
      { name: "Dead bug with light dumbbell", detail: "2 × 8 per side" },
    ],
  },
  {
    id: "gym-conditioning",
    title: "Quick Gym Conditioning",
    durationMin: 20,
    equipment: "gym",
    moves: [
      { name: "Treadmill or bike warm-up", detail: "4 minutes easy" },
      { name: "Goblet squat", detail: "40 seconds" },
      { name: "Dumbbell thruster", detail: "40 seconds" },
      { name: "Renegade row", detail: "40 seconds" },
      { name: "Rest, then repeat", detail: "20 seconds, 3 rounds" },
    ],
  },
];

function clampDay(dayNumber: number): number {
  if (!Number.isFinite(dayNumber)) return 1;
  return Math.min(30, Math.max(1, Math.round(dayNumber)));
}

function rotate(routines: readonly BonusWorkoutRoutine[], dayNumber: number): BonusWorkoutRoutine {
  return routines[(clampDay(dayNumber) - 1) % routines.length];
}

export function noGymRoutine(dayNumber: number): BonusWorkoutRoutine {
  return rotate(NO_GYM_ROUTINES, dayNumber);
}

export function gymRoutine(dayNumber: number): BonusWorkoutRoutine {
  return rotate(GYM_ROUTINES, dayNumber);
}

export function bonusWorkoutsForDay(dayNumber: number): { noGym: BonusWorkoutRoutine; gym: BonusWorkoutRoutine } {
  return { noGym: noGymRoutine(dayNumber), gym: gymRoutine(dayNumber) };
}

"use client";

import { Pause, Play, SkipForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { WorkoutSafetyNote } from "@/components/legal/WorkoutSafetyNote";
import { Button } from "@/components/ui/Button";
import { useModalDialog } from "@/components/ui/useModalDialog";
import {
  estimateSessionKcal,
  moveTargetLabel,
  totalSets,
  type GuidedRoutine,
} from "@/lib/logic/workouts";
import { beginGuidedWorkout, endGuidedWorkout } from "@/lib/review/workoutGate";
import { useAwake } from "@/lib/ui/useAwake";

type Phase = "ready" | "work" | "rest" | "done";

const GLASS_SECONDARY =
  "min-h-11 border-line bg-[rgb(255_255_255_/_0.72)] text-ink [-webkit-backdrop-filter:blur(16px)_saturate(1.4)] [backdrop-filter:blur(16px)_saturate(1.4)]";

function CountdownRing({ progress, children }: { progress: number; children: ReactNode }) {
  const size = 188;
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));

  return (
    <div className="relative grid size-[188px] shrink-0 place-items-center [@media(max-height:600px)]:size-[132px]">
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgb(var(--inset))" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgb(var(--accent))"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - clamped)}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

export function WorkoutRunner({
  routine,
  onClose,
  onSave,
}: {
  routine: GuidedRoutine;
  onClose: () => void;
  onSave: (summary: { durationSec: number; completedSets: number; estKcal: number }) => void;
}) {
  const [exercise, setExercise] = useState(0);
  const [setIndex, setSetIndex] = useState(0);
  const [completedSets, setCompletedSets] = useState(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [span, setSpan] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const dialog = useModalDialog();
  useAwake(phase !== "done");
  const started = useRef<number | null>(null);
  const title = useRef<HTMLHeadingElement>(null);

  const move = routine.moves[exercise];
  const total = totalSets(routine);
  const timed = !!move?.durationSec;

  useEffect(() => {
    beginGuidedWorkout();
    return () => endGuidedWorkout();
  }, []);

  useEffect(() => {
    let last = Date.now();
    const id = window.setInterval(() => {
      // A phone that went dark stops the ticks, not the rest: the first tick after it takes off all the time that passed.
      const now = Date.now();
      const gone = Math.max(1, Math.round((now - last) / 1000));
      last = now;
      setElapsed((n) => n + 1);
      if (!running) return;
      setRemaining((n) => {
        if (n <= gone) {
          window.setTimeout(() => finishTick(), 0);
          return 0;
        }
        return n - gone;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // finishTick closes over current phase; interval is reset when those change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, phase, exercise, setIndex]);

  // A new phase can take away or switch off the button they were on. Then they go on at the title.
  useEffect(() => {
    const now = document.activeElement;
    if (!now || now === document.body || now.matches(":disabled")) title.current?.focus({ preventScroll: true });
  }, [phase, exercise, setIndex]);

  function finishTick() {
    if (phase === "work" && timed) completeSet();
    if (phase === "rest") startWork();
  }

  function startWork() {
    if (!move) return;
    setPhase("work");
    if (move.durationSec) {
      setRemaining(move.durationSec);
      setSpan(move.durationSec);
      setRunning(true);
    } else {
      setRemaining(0);
      setSpan(0);
      setRunning(false);
    }
  }

  function completeSet() {
    if (!move) return;
    if (!started.current) started.current = Date.now();
    const nextCompleted = completedSets + 1;
    setCompletedSets(nextCompleted);
    const lastSet = setIndex + 1 >= move.sets;
    const lastMove = exercise + 1 >= routine.moves.length;
    if (lastSet && lastMove) {
      setPhase("done");
      setRunning(false);
      return;
    }
    setPhase("rest");
    setRemaining(move.restSec);
    setSpan(move.restSec);
    setRunning(true);
    if (lastSet) {
      setExercise((i) => i + 1);
      setSetIndex(0);
    } else {
      setSetIndex((i) => i + 1);
    }
  }

  function skipRest() {
    if (phase !== "rest") return;
    startWork();
  }

  const timedHold = phase === "work" && timed;
  const repSet = !timed && (phase === "ready" || phase === "work");
  const showComplete = timedHold || repSet;
  const showTimerControls = phase === "rest" || timed;
  const startIsPrimary = phase === "ready" && timed;
  const countdownTotal = phase === "ready" ? (move?.durationSec ?? 0) : span;
  const countdownLeft = phase === "ready" ? (move?.durationSec ?? 0) : remaining;
  const ringProgress = countdownTotal > 0 ? countdownLeft / countdownTotal : 1;

  const phaseName = phase === "rest" ? "Rest" : timedHold ? "Hold" : "Ready";

  const summary = useMemo(() => {
    const durationSec = Math.max(elapsed, started.current ? Math.round((Date.now() - started.current) / 1000) : elapsed);
    return {
      durationSec,
      completedSets,
      estKcal: estimateSessionKcal(routine, completedSets, durationSec),
    };
  }, [completedSets, elapsed, routine]);

  /** Once every set is done, any way out keeps the workout. */
  const leave = () => (phase === "done" ? onSave(summary) : onClose());

  if (!move && phase !== "done") return null;

  return createPortal(
    <dialog
      ref={dialog}
      aria-label={routine.title}
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
      className="m-0 !mt-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain border-0 bg-[rgb(var(--page))] px-4 text-ink pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(16px+env(safe-area-inset-top))]">
      <div className="mx-auto flex min-h-[calc(100dvh_-_40px_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] w-full max-w-md flex-col">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
            {phase === "done" ? "Workout complete" : `Exercise ${Math.min(exercise + 1, routine.moves.length)} of ${routine.moves.length}`}
          </p>
          <button type="button" onClick={leave} className="min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold text-muted">
            Close
          </button>
        </div>
        {/* Without the seconds, or it would talk every second. */}
        <p role="status" className="sr-only">
          {phase === "done" || !move ? "Workout complete" : `${phaseName}, ${move.name}, Set ${Math.min(setIndex + 1, move.sets)} of ${move.sets}`}
        </p>

        {phase !== "done" && move && (
          <div className="surface-card flex flex-1 flex-col rounded-[22px] p-4">
            {phase === "ready" && <WorkoutSafetyNote className="mb-3" />}
            <p className="text-sm text-muted">{routine.title}</p>
            <h2 ref={title} tabIndex={-1} data-dialog-title="" className="mt-1 font-serif text-[28px] font-medium tracking-[-0.04em] outline-none">{move.name}</h2>
            <p className="mt-1 text-[15px] text-muted">{move.cue}</p>
            <p className="mt-3 text-sm font-semibold tabular-nums">
              Set {Math.min(setIndex + 1, move.sets)} of {move.sets} · {moveTargetLabel(move)}
            </p>
            <div className="mt-6 grid flex-1 place-items-center [@media(max-height:600px)]:mt-3">
              <CountdownRing progress={ringProgress}>
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                  {phaseName}
                </p>
                <p className="mt-1 font-serif text-[56px] font-medium leading-none tracking-[-0.04em] tabular-nums [@media(max-height:600px)]:mt-0.5 [@media(max-height:600px)]:text-[40px]">
                  {phase === "ready" ? (timed ? move.durationSec : "Go") : remaining || (phase === "work" && !timed ? "Tap" : remaining)}
                </p>
              </CountdownRing>
            </div>
            {showTimerControls && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button
                  variant={startIsPrimary ? "primary" : "neutral"}
                  className={`whitespace-nowrap max-[359px]:!px-3 ${startIsPrimary ? "min-h-11" : GLASS_SECONDARY}`}
                  onClick={() => {
                    if (phase === "ready") {
                      started.current = Date.now();
                      startWork();
                      return;
                    }
                    setRunning((v) => !v);
                  }}
                >
                  {phase === "ready" ? <><Play size={16} aria-hidden /> Start</> : running ? <><Pause size={16} aria-hidden /> Pause</> : <><Play size={16} aria-hidden /> Resume</>}
                </Button>
                <Button variant="neutral" className={`whitespace-nowrap max-[359px]:!px-3 ${GLASS_SECONDARY}`} disabled={phase !== "rest"} onClick={skipRest}>
                  <SkipForward size={16} aria-hidden /> Skip Rest
                </Button>
              </div>
            )}
            {showComplete && (
              <Button className="mt-2 min-h-11" onClick={completeSet}>
                Complete set
              </Button>
            )}
            <p className="mt-3 text-center text-xs tabular-nums text-muted">{completedSets} of {total} sets done</p>
          </div>
        )}

        {phase === "done" && (
          <div className="surface-card flex flex-1 flex-col rounded-[22px] p-4">
            <h2 ref={title} tabIndex={-1} className="font-serif text-[28px] font-medium tracking-[-0.04em] outline-none">Nice work</h2>
            <p className="mt-1 text-sm text-muted">An optional extra. Your day counts either way.</p>
            <dl className="mt-4 space-y-3">
              <div className="flex min-h-11 items-center justify-between">
                <dt className="text-muted">Duration</dt>
                <dd className="font-semibold tabular-nums">{Math.floor(summary.durationSec / 60)}:{String(summary.durationSec % 60).padStart(2, "0")}</dd>
              </div>
              <div className="flex min-h-11 items-center justify-between">
                <dt className="text-muted">Sets completed</dt>
                <dd className="font-semibold tabular-nums">{summary.completedSets}</dd>
              </div>
              <div className="flex min-h-11 items-center justify-between">
                <dt className="text-muted">Estimated burn</dt>
                <dd className="font-semibold tabular-nums">~{summary.estKcal} kcal</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-muted">Calories are a rough estimate, not a measurement.</p>
            <Button className="mt-auto min-h-11" onClick={() => onSave(summary)}>Save & Finish</Button>
          </div>
        )}
      </div>
    </dialog>,
    document.body,
  );
}

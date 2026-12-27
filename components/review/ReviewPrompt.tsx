"use client";

import { Check, LoaderCircle, Star } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { checkPop, checkSpring, pressSpring } from "@/components/ui/springs";
import "./review-prompt.css";

export type ReviewSubmission = { rating: 1 | 2 | 3 | 4 | 5; comment: string; canFeature: boolean };

export type ReviewPromptProps = {
  open: boolean;
  onSubmit: (r: ReviewSubmission) => void | Promise<void>;
  onDismiss: () => void; // 'Not now', backdrop tap, Escape
  submitting?: boolean;
  error?: string | null;
  appDay?: number;
};

const TITLE = "How's EasyLean going so far?";
const RATINGS = [1, 2, 3, 4, 5] as const;
const COMMENT_MAX = 500;

function subtext(appDay?: number) {
  if (typeof appDay === "number" && appDay >= 2) {
    return `You're ${appDay} days in. A quick rating helps us make your plan better.`;
  }
  return "You're a few days in. A quick rating helps us make your plan better.";
}

export function ReviewPrompt({ open, onSubmit, onDismiss, submitting = false, error = null, appDay }: ReviewPromptProps) {
  const reduce = useReducedMotion();
  const commentId = useId();
  const featureId = useId();
  const errorId = useId();
  const firstStar = useRef<HTMLButtonElement>(null);
  const thanksRef = useRef<HTMLHeadingElement>(null);
  const starRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [rating, setRating] = useState<ReviewSubmission["rating"] | null>(null);
  const [comment, setComment] = useState("");
  const [canFeature, setCanFeature] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = submitting || pending;

  useEffect(() => {
    if (!open) return;
    setRating(null);
    setComment("");
    setCanFeature(false);
    setThanks(false);
    setPending(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      if (thanks) thanksRef.current?.focus();
      else firstStar.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, thanks]);

  if (!open) return null;

  function choose(next: ReviewSubmission["rating"]) {
    setRating(next);
    starRefs.current[next - 1]?.focus();
  }

  function onStarKey(event: KeyboardEvent<HTMLButtonElement>, value: ReviewSubmission["rating"]) {
    const current = rating ?? value;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      choose((Math.min(5, current + 1) as ReviewSubmission["rating"]));
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      choose((Math.max(1, current - 1) as ReviewSubmission["rating"]));
    } else if (event.key === "Home") {
      event.preventDefault();
      choose(1);
    } else if (event.key === "End") {
      event.preventDefault();
      choose(5);
    }
  }

  async function submit() {
    if (rating == null || busy || thanks) return;
    setPending(true);
    try {
      await onSubmit({ rating, comment: comment.trim(), canFeature });
      setThanks(true);
    } catch {
      // Parent surfaces the failure through `error`.
    } finally {
      setPending(false);
    }
  }

  const showThanks = thanks && !error;
  const tabStop = rating ?? 1;

  return (
    <Sheet title={TITLE} onClose={onDismiss}>
      <AnimatePresence mode="wait" initial={false}>
        {showThanks ? (
          <motion.div
            key="thanks"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -6 }}
            transition={checkSpring}
            className="flex flex-col items-center px-2 py-8 text-center"
          >
            <span className="mb-4 grid size-14 place-items-center rounded-full bg-pale text-action">
              <motion.span initial={reduce ? false : { scale: 0.7 }} animate={reduce ? { scale: 1 } : checkPop} transition={checkSpring}>
                <Check size={28} strokeWidth={2.6} aria-hidden />
              </motion.span>
            </span>
            <h3 ref={thanksRef} tabIndex={-1} className="font-serif text-xl font-medium tracking-[-0.03em] outline-none">
              Thanks! Your feedback goes straight to the team.
            </h3>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -6 }}
            transition={checkSpring}
          >
            <p className="text-[15px] leading-relaxed text-muted">{subtext(appDay)}</p>

            <div
              role="radiogroup"
              aria-label="Rating"
              aria-required="true"
              className="mt-5 flex items-center justify-between gap-1"
            >
              {RATINGS.map((value) => {
                const selected = rating != null && value <= rating;
                const checked = rating === value;
                return (
                  <motion.button
                    key={value}
                    ref={(node) => {
                      starRefs.current[value - 1] = node;
                      if (value === 1) firstStar.current = node;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    aria-label={`Rate ${value} stars`}
                    tabIndex={tabStop === value ? 0 : -1}
                    disabled={busy}
                    onClick={() => choose(value)}
                    onKeyDown={(event) => onStarKey(event, value)}
                    className={`review-star press${selected ? " is-filled" : ""}`}
                    animate={reduce ? undefined : selected ? { scale: [1, 1.16, 1] } : { scale: 1 }}
                    transition={pressSpring}
                  >
                    <Star size={28} strokeWidth={selected ? 1.6 : 1.8} aria-hidden />
                  </motion.button>
                );
              })}
            </div>

            <div className="mt-5">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <label htmlFor={commentId} className="text-sm font-medium">
                  Leave a review (optional)
                </label>
                <span className="text-xs tabular-nums text-muted" aria-live="polite">
                  {comment.length}/{COMMENT_MAX}
                </span>
              </div>
              <textarea
                id={commentId}
                value={comment}
                maxLength={COMMENT_MAX}
                disabled={busy}
                placeholder="What's working? What's annoying? (optional)"
                aria-label="Leave a review (optional)"
                onChange={(event) => setComment(event.target.value.slice(0, COMMENT_MAX))}
                className="review-field review-glass"
              />
            </div>

            <label htmlFor={featureId} className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-left text-sm leading-5 text-ink">
              <input
                id={featureId}
                type="checkbox"
                checked={canFeature}
                disabled={busy}
                onChange={(event) => setCanFeature(event.target.checked)}
                className="size-5 shrink-0 accent-[rgb(var(--action))]"
              />
              <span>OK to feature my review on easylean.app</span>
            </label>

            {error && (
              <p id={errorId} role="alert" className="mt-3 text-sm text-streak-dark">
                {error}
              </p>
            )}

            <Button
              className="mt-4"
              disabled={rating == null || busy}
              aria-describedby={error ? errorId : undefined}
              onClick={() => void submit()}
            >
              {busy ? (
                <>
                  <LoaderCircle size={18} className="animate-spin" aria-hidden />
                  Sending…
                </>
              ) : (
                "Submit"
              )}
            </Button>
            <button
              type="button"
              onClick={onDismiss}
              disabled={busy}
              className="mt-1 inline-flex min-h-11 w-full items-center justify-center text-sm font-semibold text-muted disabled:text-dot"
            >
              Not now
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

"use client";

import { Star } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FeatureShareCheckbox } from "@/components/review/FeatureShareCheckbox";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { checkSpring, pressSpring, softSpring } from "@/components/ui/springs";
import { REVIEW_COMMENT_MAX, clipReviewComment } from "@/lib/review/comment";
import { reviewDaysCopy } from "@/lib/review/prompt";
import "./review-prompt.css";

export interface ReviewPromptSubmit {
  rating: number;
  comment: string;
  canFeature: boolean;
}

export function ReviewPrompt({
  open,
  appDay,
  onSubmit,
  onDismiss,
}: {
  open: boolean;
  appDay?: number | null;
  onSubmit: (input: ReviewPromptSubmit) => Promise<void> | void;
  onDismiss: () => void;
}) {
  const daysIn = reviewDaysCopy(appDay);
  const reduce = useReducedMotion();
  const titleId = useId();
  const commentId = useId();
  const featureId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [canFeature, setCanFeature] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setRating(0);
      setComment("");
      setCanFeature(false);
      setThanks(false);
      setBusy(false);
      setError("");
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => dialog.current?.focus());
    return () => {
      document.body.style.overflow = previous;
      window.cancelAnimationFrame(frame);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!thanks) onDismiss();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onDismiss, thanks]);

  async function submit() {
    if (!rating || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit({ rating, comment: clipReviewComment(comment), canFeature });
      setThanks(true);
    } catch {
      setError("Could not send that just now. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function chooseRating(next: number) {
    setRating(next);
  }

  function onStarKey(event: React.KeyboardEvent<HTMLButtonElement>, star: number) {
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      chooseRating(Math.min(5, star + 1));
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      chooseRating(Math.max(1, star - 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      chooseRating(1);
    } else if (event.key === "End") {
      event.preventDefault();
      chooseRating(5);
    }
  }

  if (!mounted) return null;

  const motionProps = reduce
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 1 } }
    : {
        initial: { opacity: 0, scale: 0.96, y: 24 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0.98, y: 16 },
        transition: softSpring,
      };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="review-prompt-scrim fixed inset-0 z-[60] flex items-end justify-center overflow-x-hidden overflow-y-auto bg-ink/40 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-[calc(16px+env(safe-area-inset-top))] sm:items-center"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduce ? undefined : { opacity: 0 }}
          onClick={() => {
            if (!thanks) onDismiss();
          }}
        >
          <motion.div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="review-prompt-card glass glass-strong my-auto w-full max-w-md overflow-x-hidden rounded-card p-0 outline-none"
            {...motionProps}
            onClick={(event) => event.stopPropagation()}
          >
            <Card className="review-prompt-body border-0 bg-transparent p-6 shadow-none">
              {thanks ? (
                <div className="space-y-5 text-center">
                  <h2 id={titleId} className="font-serif text-[26px] font-medium tracking-[-0.04em]">
                    Thanks! Your feedback goes straight to the team.
                  </h2>
                  <Button onClick={onDismiss}>Done</Button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <h2 id={titleId} className="font-serif text-[26px] font-medium leading-[1.15] tracking-[-0.04em]">
                      How&apos;s EasyLean going so far?
                    </h2>
                    <p className="text-[15px] leading-snug text-muted">{daysIn}</p>
                  </div>

                  <div role="radiogroup" aria-label="Star rating" className="flex justify-center gap-0.5 py-0.5">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const selected = rating >= star;
                      return (
                        <motion.button
                          key={star}
                          type="button"
                          role="radio"
                          aria-checked={rating === star}
                          aria-label={star === 1 ? "1 star" : `${star} stars`}
                          tabIndex={rating === star || (rating === 0 && star === 1) ? 0 : -1}
                          onClick={() => chooseRating(star)}
                          onKeyDown={(event) => onStarKey(event, rating || star)}
                          className={`review-star grid size-11 min-h-11 min-w-11 place-items-center rounded-full${selected ? " is-selected" : ""}`}
                          whileHover={reduce ? undefined : { scale: 1.08 }}
                          whileTap={reduce ? undefined : { scale: 0.94 }}
                          transition={pressSpring}
                        >
                          <motion.span
                            animate={reduce || !selected ? { scale: 1 } : { scale: [1, 1.2, 1] }}
                            transition={reduce ? { duration: 0 } : { ...checkSpring, delay: star * 0.03 }}
                          >
                            <Star
                              size={28}
                              aria-hidden
                              className={selected ? "fill-streak text-streak" : "fill-inset text-line"}
                              strokeWidth={1.75}
                            />
                          </motion.span>
                        </motion.button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={commentId} className="sr-only">
                      Leave a review
                    </label>
                    <textarea
                      id={commentId}
                      value={comment}
                      maxLength={REVIEW_COMMENT_MAX}
                      rows={3}
                      placeholder="What's working? What's annoying? (optional)"
                      onChange={(event) => setComment(clipReviewComment(event.target.value))}
                      className="review-comment min-h-[96px] w-full resize-none rounded-control px-3.5 py-3 text-[15px] leading-relaxed text-ink outline-none"
                    />
                    <p className="text-right text-xs tabular-nums text-muted" aria-live="polite">
                      {comment.length}/{REVIEW_COMMENT_MAX}
                    </p>
                  </div>

                  <FeatureShareCheckbox id={featureId} checked={canFeature} onChange={setCanFeature} />

                  {error && <p className="text-sm text-streak-dark">{error}</p>}

                  <div className="space-y-2.5 pt-0.5">
                    <Button data-keyboard-action="" disabled={!rating || busy} onClick={() => void submit()}>
                      Submit
                    </Button>
                    <Button variant="neutral" onClick={onDismiss}>
                      Not now
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

"use client";

import { Star } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "@/components/ui/motion";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FeatureShareCheckbox } from "@/components/review/FeatureShareCheckbox";
import { Button } from "@/components/ui/Button";
import { lockScroll } from "@/components/ui/lockScroll";
import { pressSpring, softSpring } from "@/components/ui/springs";
import { REVIEW_COMMENT_MAX, clipReviewComment } from "@/lib/review/comment";
import { reviewDaysCopy } from "@/lib/review/prompt";
import "./review-prompt.css";

export interface ReviewPromptSubmit {
  rating: number;
  comment: string;
  canFeature: boolean;
}

/** Where Tab goes from place `at` of `count` (-1 is the card itself). Null leaves the step to the browser. */
export function tabStop(at: number, count: number, back: boolean): number | null {
  if (count === 0) return null;
  if (back) return at <= 0 ? count - 1 : null;
  return at === -1 || at === count - 1 ? 0 : null;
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
    const before = document.activeElement;
    const unlock = lockScroll();
    const frame = window.requestAnimationFrame(() => dialog.current?.focus({ preventScroll: true }));
    return () => {
      unlock();
      window.cancelAnimationFrame(frame);
      // Back to where they were, but not into a text field: that would bring up the keyboard.
      if (before instanceof HTMLElement && before.isConnected && !before.matches("input, textarea")) before.focus({ preventScroll: true });
    };
  }, [open]);

  // The thank-you takes the place of the button they pressed. The card is named by it, so it is read out.
  useEffect(() => {
    if (thanks) dialog.current?.focus({ preventScroll: true });
  }, [thanks]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        // Escape always closes it, the thank-you included: Done does the same there.
        onDismiss();
      }
      if (event.key === "Tab" && dialog.current) {
        const stops = [...dialog.current.querySelectorAll<HTMLElement>("button, textarea, input")].filter((el) => el.tabIndex >= 0 && !el.matches(":disabled"));
        const next = tabStop(stops.indexOf(document.activeElement as HTMLElement), stops.length, event.shiftKey);
        if (next === null) return;
        event.preventDefault();
        stops[next].focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onDismiss]);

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

  function onStarKey(event: React.KeyboardEvent<HTMLButtonElement>, star: number) {
    const next =
      event.key === "ArrowRight" || event.key === "ArrowUp" ? Math.min(5, star + 1)
      : event.key === "ArrowLeft" || event.key === "ArrowDown" ? Math.max(1, star - 1)
      : event.key === "Home" ? 1
      : event.key === "End" ? 5
      : null;
    if (next === null) return;
    event.preventDefault();
    setRating(next);
    event.currentTarget.parentElement?.querySelectorAll<HTMLElement>("[role=radio]")[next - 1]?.focus();
  }

  if (!mounted) return null;

  const motionProps = reduce
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 1 } }
    : {
        initial: { opacity: 0, scale: 0.96, y: 16 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0.98, y: 10 },
        transition: softSpring,
      };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="review-prompt-scrim fixed inset-0 z-[60] flex items-start justify-center overflow-x-hidden overflow-y-auto overscroll-contain bg-ink/40 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-[calc(16px+env(safe-area-inset-top))]"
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
            className="review-prompt-card my-auto flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-card bg-surface shadow-float outline-none"
            {...motionProps}
            onClick={(event) => event.stopPropagation()}
          >
            {/*
              Never taller than the screen: the questions scroll inside the card, and its buttons stay in view under them.
              With the keyboard up there is no room for that, so the whole card scrolls as one piece.
            */}
            <div className="review-prompt-body flex min-h-0 flex-col [html[data-keyboard-open=true]_&]:block">
              {thanks ? (
                <div className="space-y-5 p-6 text-center">
                  <h2 id={titleId} className="font-serif text-[26px] font-medium tracking-[-0.04em]">
                    Thanks! Your feedback goes straight to the team.
                  </h2>
                  <Button onClick={onDismiss}>Done</Button>
                </div>
              ) : (
                <>
                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 pb-4 pt-6 [@media(max-height:600px)]:space-y-3 [@media(max-height:600px)]:px-5 [@media(max-height:600px)]:pb-2 [@media(max-height:600px)]:pt-4 [html[data-keyboard-open=true]_&]:overflow-visible">
                  <div className="space-y-2">
                    <h2 id={titleId} className="text-balance font-serif text-[26px] font-medium leading-[1.15] tracking-[-0.04em]">
                      How&apos;s EasyLean going so far?
                    </h2>
                    <p className="text-pretty text-[15px] leading-snug text-muted">{daysIn}</p>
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
                          onClick={() => setRating(star)}
                          onKeyDown={(event) => onStarKey(event, rating || star)}
                          className={`review-star grid size-11 min-h-11 min-w-11 place-items-center rounded-full${selected ? " is-selected" : ""}`}
                          whileHover={reduce ? undefined : { scale: 1.08 }}
                          whileTap={reduce ? undefined : { scale: 0.94 }}
                          transition={pressSpring}
                        >
                          <Star
                            size={28}
                            aria-hidden
                            className={selected ? "fill-streak text-streak" : "text-muted"}
                            strokeWidth={selected ? 1.6 : 1.8}
                          />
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
                      className="review-comment min-h-[96px] w-full [@media(max-height:600px)]:h-[76px] [@media(max-height:600px)]:min-h-0 resize-none rounded-control px-3.5 py-3 text-[15px] leading-relaxed text-ink outline-none"
                    />
                    <p className="text-right text-xs tabular-nums text-muted" aria-live="polite">
                      {comment.length}/{REVIEW_COMMENT_MAX}
                    </p>
                  </div>

                  <FeatureShareCheckbox id={featureId} checked={canFeature} onChange={setCanFeature} />

                  {error && <p role="alert" className="text-sm text-streak-dark">{error}</p>}
                </div>
                {/* Side by side on a short phone, so every question fits above them. */}
                <div className="grid shrink-0 gap-2.5 border-t border-line px-6 pb-6 pt-4 [@media(max-height:600px)]:grid-cols-2 [@media(max-height:600px)]:px-5 [@media(max-height:600px)]:pb-4 [@media(max-height:600px)]:pt-3">
                  <Button data-keyboard-action="" disabled={!rating || busy} onClick={() => void submit()}>
                    Submit
                  </Button>
                  <Button variant="neutral" onClick={onDismiss}>
                    Not now
                  </Button>
                </div>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

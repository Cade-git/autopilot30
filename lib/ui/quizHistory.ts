/**
 * One browser history entry per quiz page, so Back, Forward and the phone's back swipe move through the quiz.
 * Entry n - 1 always holds page n: `openQuizAt` fills in the pages before it when a saved quiz is reopened.
 */
type QuizWindow = Pick<Window, "history" | "addEventListener" | "removeEventListener" | "setTimeout" | "clearTimeout">;

export function quizEntryStep(win: Pick<Window, "history"> = window): number | null {
  const step = (win.history.state as { quizStep?: unknown } | null)?.quizStep;
  return typeof step === "number" ? step : null;
}

export function pushQuizStep(step: number, win: Pick<Window, "history"> = window): void {
  win.history.pushState({ quizStep: step }, "");
}

/** Starts the quiz on `step`, or on the page this entry already holds after a reload. Returns the page to show. */
export function openQuizAt(step: number, furthest: number, win: Pick<Window, "history"> = window): number {
  const entry = quizEntryStep(win);
  if (entry === null) {
    win.history.replaceState({ ...(win.history.state as object | null), quizStep: 1 }, "");
    const last = Math.min(step, furthest);
    for (let n = 2; n <= last; n++) pushQuizStep(n, win);
    return Math.max(1, last);
  }
  if (entry <= furthest) return entry;
  // Answers that page needs are gone, for example after another person signed in.
  win.history.go(furthest - entry);
  return furthest;
}

let leaving: Promise<void> | null = null;
/** Goes back to the quiz's first entry, so replacing that one leaves no quiz pages behind for Back to land on. */
export function leaveQuizHistory(win: QuizWindow = window): Promise<void> {
  const step = quizEntryStep(win);
  if (leaving) return leaving;
  if (step === null || step <= 1) return Promise.resolve();
  leaving = new Promise<void>((resolve) => {
    const done = () => {
      win.clearTimeout(fallback);
      win.removeEventListener("popstate", done);
      leaving = null;
      resolve();
    };
    const fallback = win.setTimeout(done, 500);
    win.addEventListener("popstate", done);
    win.history.go(1 - step);
  });
  return leaving;
}
export const leavingQuiz = () => leaving !== null;

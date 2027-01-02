const PREFIX = "easylean:plan-reveal-seen:";
const QUIZ_KEY = "easylean:plan-reveal-quiz";

function randomId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `quiz-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

export function currentPlanRevealQuizId(): string {
  try {
    const existing = localStorage.getItem(QUIZ_KEY);
    if (existing) return existing;
    const id = randomId();
    localStorage.setItem(QUIZ_KEY, id);
    return id;
  } catch {
    return "session";
  }
}

export function startNewPlanRevealQuiz(): string {
  const id = randomId();
  try {
    localStorage.setItem(QUIZ_KEY, id);
  } catch {
    // Private mode can block storage. The in-memory session flag still covers this visit.
  }
  return id;
}

export function planRevealSeenKey(quizId: string): string {
  return `${PREFIX}${quizId || "session"}`;
}

export function hasSeenPlanReveal(quizId: string): boolean {
  try {
    return localStorage.getItem(planRevealSeenKey(quizId)) === "1";
  } catch {
    return false;
  }
}

export function markPlanRevealSeen(quizId: string): void {
  try {
    localStorage.setItem(planRevealSeenKey(quizId), "1");
  } catch {
    // Private mode can block storage. The in-memory session flag still covers this visit.
  }
}

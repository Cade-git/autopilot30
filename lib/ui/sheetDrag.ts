/** How far a sheet must be pulled down, in px, before letting go closes it. */
export const CLOSE_DISTANCE = 120;
/** Or how fast, in px per ms, whatever the distance. */
export const CLOSE_SPEED = 0.6;
/** A finger has to travel this far before it counts as a pull, so a tap on Close stays a tap. */
export const SLOP = 6;

export interface Pull {
  startY: number;
  y: number;
  /** Time and place of the sample before the last one, for speed. */
  prevY: number;
  prevAt: number;
  at: number;
  pulling: boolean;
}

export const startPull = (y: number, at: number): Pull => ({ startY: y, y, prevY: y, prevAt: at, at, pulling: false });

/** The next state of a pull, and how far down the sheet should sit. It never moves up past its resting place. */
export function movePull(pull: Pull, y: number, at: number): { pull: Pull; offset: number } {
  const pulling = pull.pulling || y - pull.startY > SLOP;
  const next = { ...pull, prevY: pull.y, prevAt: pull.at, y, at, pulling };
  return { pull: next, offset: pulling ? Math.max(0, y - pull.startY) : 0 };
}

/** Whether letting go here closes the sheet. A pull that ends moving up never does. */
export function pullCloses(pull: Pull): boolean {
  if (!pull.pulling) return false;
  const distance = pull.y - pull.startY;
  const elapsed = pull.at - pull.prevAt;
  const speed = elapsed > 0 ? (pull.y - pull.prevY) / elapsed : 0;
  if (speed < 0) return false;
  return distance > CLOSE_DISTANCE || (distance > SLOP && speed > CLOSE_SPEED);
}

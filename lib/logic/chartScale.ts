/** The arithmetic of the weight chart: where things go. Drawing is in components/progress/WeightChartPlot. */

export interface Point {
  x: number;
  y: number;
}

/** Whole numbers for the lines across, at most `most` of them, all inside the range. */
export function valueTicks([low, high]: readonly [number, number], most = 5): number[] {
  const span = high - low;
  if (!(span > 0)) return [low];
  let step = 1;
  for (let ten = 1; ; ten *= 10) {
    const fits = [1, 2, 5].map((n) => n * ten).find((n) => Math.floor(high / n) - Math.ceil(low / n) + 1 <= most);
    if (fits) {
      step = fits;
      break;
    }
  }
  const ticks: number[] = [];
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) ticks.push(v);
  return ticks;
}

/** Which days get a date under them: today, and back from it every so many days, as close together as `room` allows. */
export function dateTicks(count: number, width: number, room = 62): number[] {
  if (count <= 1) return count === 1 ? [0] : [];
  const step = Math.max(1, Math.ceil((room * (count - 1)) / width));
  const ticks: number[] = [];
  for (let i = count - 1; i >= 0; i -= step) ticks.unshift(i);
  return ticks;
}

const r = (n: number) => Math.round(n * 100) / 100;

/** A smooth line through every point that never rises above or dips below the days it runs between. */
export function smoothPath(points: readonly Point[]): string {
  if (!points.length) return "";
  const [first] = points;
  if (points.length === 1) return `M${r(first.x)},${r(first.y)}h0`;
  const slope = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangent = points.map((_, i) => {
    const [before, after] = [slope[i - 1] ?? slope[i], slope[i] ?? slope[i - 1]];
    if (before * after <= 0) return 0;
    const mean = (before + after) / 2;
    const limit = 3 * Math.min(Math.abs(before), Math.abs(after));
    return Math.sign(mean) * Math.min(Math.abs(mean), limit);
  });
  return points.slice(1).reduce((path, p, i) => {
    const from = points[i];
    const third = (p.x - from.x) / 3;
    return `${path}C${r(from.x + third)},${r(from.y + tangent[i] * third)},${r(p.x - third)},${r(p.y - tangent[i + 1] * third)},${r(p.x)},${r(p.y)}`;
  }, `M${r(first.x)},${r(first.y)}`);
}

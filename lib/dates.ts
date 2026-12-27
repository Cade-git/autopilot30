/** Local (not UTC) YYYY-MM-DD helpers. */
export function toDateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, days: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** Whole calendar days from a to b. Rounding absorbs daylight-saving shifts. */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDateKey(b).getTime() - parseDateKey(a).getTime()) / 86_400_000);
}

export function formatShortDate(key: string): string {
  return parseDateKey(key).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "Mar 14", with the year when it is not the year of `today`. */
export function formatYearDate(key: string, today: string): string {
  return key.slice(0, 4) === today.slice(0, 4) ? formatShortDate(key) : parseDateKey(key).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatWeekday(key: string): string {
  return parseDateKey(key).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

/** True only for a real calendar date in a sane range, written YYYY-MM-DD. */
export function isDateKey(v: unknown): v is string {
  return typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && toDateKey(parseDateKey(v)) === v;
}

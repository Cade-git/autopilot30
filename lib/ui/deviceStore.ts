/** Small notes on this device. When storage is blocked they last as long as the page. */
const memory: Record<string, string> = {};
type Area = "localStorage" | "sessionStorage";

export function readNote(area: Area, key: string): string | null {
  try {
    return window[area].getItem(key) ?? memory[key] ?? null;
  } catch {
    return memory[key] ?? null;
  }
}

export function writeNote(area: Area, key: string, value: string): void {
  try {
    window[area].setItem(key, value);
    delete memory[key];
  } catch {
    memory[key] = value;
  }
}

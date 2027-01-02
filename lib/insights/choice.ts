import { insightsEnabled, isShow, optedOut } from "./flag";
import { CHOICE_EVENT, INSIGHTS_KEY, STEPS_KEY } from "./forget";
import { INSIGHTS_NOTICE_VERSION } from "./notice";

export interface Choice { version: string; on: boolean; visitor: string; /** The account the server has tied this device to. */ user?: string; /** A no the server hasn't heard yet. */ untold?: boolean; /** Given while nobody was signed in. Gone once somebody is, for then it is theirs. */ guest?: boolean }

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

/** Null when they weren't asked yet, or not about the notice as it is now. */
export function readChoice(): Choice | null {
  try {
    const v = JSON.parse(localStorage.getItem(INSIGHTS_KEY) ?? "null") as Partial<Choice> | null;
    return v?.version === INSIGHTS_NOTICE_VERSION && typeof v.on === "boolean" && typeof v.visitor === "string" && UUID.test(v.visitor) ? (v as Choice) : null;
  } catch {
    return null;
  }
}

function keep(choice: Choice): boolean {
  try {
    localStorage.setItem(INSIGHTS_KEY, JSON.stringify(choice));
    if (!choice.on) localStorage.removeItem(STEPS_KEY);
    window.dispatchEvent(new Event(CHOICE_EVENT));
    return true;
  } catch {
    return false; // Can't remember a yes, so it isn't one.
  }
}

/** Only after a yes, and never for a browser that says no, the demo or filming. */
export const mayCount = (): boolean => insightsEnabled() && !optedOut() && !isShow() && readChoice()?.on === true;

/** Sends to our own server. Null when it couldn't be reached. */
export async function tell(body: object): Promise<boolean | null> {
  try {
    const res = await fetch("/api/insights", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
    return res.ok ? ((await res.json()) as { on?: boolean }).on === true : null;
  } catch {
    return null;
  }
}

/** Saves the answer. A yes counts once the server has it; a no counts at once. False when it has to be tried again. */
export async function choose(on: boolean, guest?: boolean): Promise<boolean> {
  const before = readChoice();
  const visitor = before?.visitor ?? crypto.randomUUID();
  const whose = { guest: guest ?? before?.guest };
  if (!on) keep({ version: INSIGHTS_NOTICE_VERSION, on: false, visitor, untold: true, ...whose });
  const said = await tell({ action: "choose", on, visitor, version: INSIGHTS_NOTICE_VERSION });
  if (on) return said === true && keep({ ...before, version: INSIGHTS_NOTICE_VERSION, on: true, visitor, ...whose });
  if (said !== null) keep({ version: INSIGHTS_NOTICE_VERSION, on: false, visitor, ...whose });
  return true;
}

/** A no given without a connection still has to delete what was stored. */
export async function retell(): Promise<void> {
  if (insightsEnabled() && readChoice()?.untold) await choose(false);
}

let allowed: Promise<boolean> | null = null;
/** Asks our server once per visit, which looks at the browser's privacy signal itself. Nothing loads without its yes. */
export const serverAllows = (): Promise<boolean> =>
  (allowed ??= fetch("/api/insights", { cache: "no-store" }).then(async (res) => res.ok && ((await res.json()) as { on?: boolean }).on === true).catch(() => { allowed = null; return false; }));

/** The server says this person opted out, perhaps on another phone. */
export function heardNo(): void {
  const choice = readChoice();
  if (choice?.on) keep({ ...choice, on: false });
}

/** Somebody signed in, so an answer given just before that is theirs from now on. */
export function settleChoice(): void {
  const choice = readChoice();
  if (choice?.guest) keep({ ...choice, guest: undefined });
}

export function tiedTo(user: string): void {
  const choice = readChoice();
  if (choice) keep({ ...choice, user });
}

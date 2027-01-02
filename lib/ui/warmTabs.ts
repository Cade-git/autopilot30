import { useEffect, useState } from "react";
import { afterIdle } from "../idle";
import { resolveBuildId } from "../buildId";

/** Where people usually go next, likeliest first. */
const NEXT: Record<string, string[]> = {
  "/today": ["/meals", "/groceries", "/progress", "/settings"],
  "/meals": ["/groceries", "/today", "/progress", "/settings"],
  "/groceries": ["/meals", "/today", "/progress", "/settings"],
  "/progress": ["/today", "/meals", "/groceries", "/settings"],
  "/settings": ["/today", "/meals", "/groceries", "/progress"],
};
/** Each one costs the server two sign-in checks, so an open asks it for no more than this. */
const FROM_SERVER = 2;
/** The switches public/sw.js answers from this device: those that loaded ahead before, on this same release. */
const SAVED_KEY = "easylean:saved-tabs";

type Saved = { build: string; switches: string[] };

export function readSavedSwitches(build: string, storage: Pick<Storage, "getItem"> | null): string[] {
  try {
    const saved = JSON.parse(storage?.getItem(SAVED_KEY) ?? "null") as Partial<Saved> | null;
    return saved?.build === build && Array.isArray(saved.switches) ? saved.switches : [];
  } catch {
    return [];
  }
}

/** Every tab that is on this device already, which costs nothing, and the two likeliest that are not. */
export function tabsToWarm(from: string, saved: readonly string[]): string[] {
  const next = NEXT[from] ?? [];
  const here = next.filter((to) => saved.includes(`${from}>${to}`));
  return [...here, ...next.filter((to) => !here.includes(to)).slice(0, FROM_SERVER)];
}

const chosen = new Map<string, string[]>();
/** Picks once per screen and page load, so the tab bar and the top bar agree. */
function choose(from: string): string[] {
  const before = chosen.get(from);
  if (before) return before;
  const build = resolveBuildId();
  const saved = readSavedSwitches(build, window.localStorage);
  const tabs = tabsToWarm(from, saved);
  chosen.set(from, tabs);
  // Without the worker nothing is kept, so the next open has to ask the server again.
  if (navigator.serviceWorker?.controller) {
    try {
      const switches = [...new Set([...saved, ...tabs.map((to) => `${from}>${to}`)])];
      window.localStorage.setItem(SAVED_KEY, JSON.stringify({ build, switches } satisfies Saved));
    } catch {
      // Blocked storage: two tabs at a time is all it gets.
    }
  }
  return tabs;
}

/** The tabs to load ahead on this screen, once the page is idle. The others start loading when a finger lands on them. */
export function useWarmTabs(pathname: string): string[] {
  const [idle, setIdle] = useState(false);
  useEffect(() => afterIdle(() => setIdle(true)), []);
  return idle ? choose(pathname) : [];
}

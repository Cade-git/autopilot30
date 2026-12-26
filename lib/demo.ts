import type { AppState } from "./types";

export const DEMO_PROFILE_ID = "demo";
export const isDemo = (s: AppState | null) => s?.profile?.id === DEMO_PROFILE_ID;

/** Hidden Creator / Filming Mode sample. Distinct from the public Day 7 demo. */
export const FILMING_PROFILE_ID = "filming";
export const isFilming = (s: AppState | null) => s?.profile?.id === FILMING_PROFILE_ID;

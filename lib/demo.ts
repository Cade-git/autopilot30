import type { AppState } from "./types";

export const DEMO_PROFILE_ID = "demo";
export const isDemo = (s: AppState | null) => s?.profile?.id === DEMO_PROFILE_ID;

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchImportStatus, type ImportStatus } from "@/lib/recipeImport";
import { useApp } from "@/lib/store";

/** The last answer, and whose it was. Kept only while the app stays open, and never shown to anybody else. */
export type KnownStatus = { who: string | null; status: ImportStatus | null };
let known: KnownStatus | null = null;

/** The answer to show before the server has replied again: the last one, if it was this person's. `undefined` when there is none. */
export function rememberedStatus(last: KnownStatus | null, who: string | null): ImportStatus | null | undefined {
  return last && last.who === who ? last.status : undefined;
}

/**
 * What the server says this person may import. `status` stays null while it is unknown, and then nothing is offered.
 * The server is asked every time. Until it answers, the last answer of this visit is shown, so coming back to
 * My Recipes does not flash a placeholder. The server still decides each import when it is tried.
 */
export function useImportStatus(): { status: ImportStatus | null; checked: boolean; refresh: () => void } {
  const who = useApp().accountUser ?? null;
  const remembered = rememberedStatus(known, who);
  const [status, setStatus] = useState<ImportStatus | null>(remembered ?? null);
  const [checked, setChecked] = useState(remembered !== undefined);
  const live = useRef(true);
  const refresh = useCallback(() => {
    void fetchImportStatus().then((next) => {
      known = { who, status: next };
      if (!live.current) return;
      setStatus(next);
      setChecked(true);
    });
  }, [who]);
  useEffect(() => {
    live.current = true;
    refresh();
    return () => { live.current = false; };
  }, [refresh]);
  return { status, checked, refresh };
}

export const canImportRecipes = (status: ImportStatus | null) => !!status && (status.link.enabled || status.photo.enabled);

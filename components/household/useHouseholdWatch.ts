import { useEffect } from "react";
import { useApp } from "@/lib/store";

/**
 * Keeps what others did up to date while a shared screen is open. A tab that is put away stops asking: the pager takes
 * its effects down with it.
 */
export function useHouseholdWatch() {
  const { watchHousehold } = useApp();
  useEffect(() => {
    void watchHousehold();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void watchHousehold(); }, 20_000);
    return () => window.clearInterval(timer);
  }, [watchHousehold]);
}

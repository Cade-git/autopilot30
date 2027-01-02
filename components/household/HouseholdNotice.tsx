"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { HOUSEHOLD_NOTICE, HOUSEHOLD_NOTICE_VERSION } from "@/lib/householdNotice";
import { useApp } from "@/lib/store";
import { NoticeText } from "./Agreements";

const KEY = "easylean:household-notice";

/** Shown once to people who agreed to earlier Terms. It only tells them; nothing has to be accepted. */
export function HouseholdNotice() {
  const { accountUser, consented, currentConsent } = useApp();
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    try { setSeen(window.localStorage.getItem(KEY) === HOUSEHOLD_NOTICE_VERSION); } catch { /* Can't remember it was read, so don't show it every time. */ }
  }, []);
  if (seen || !HOUSEHOLD_NOTICE.existingUsers || !accountUser || !consented || currentConsent !== false) return null;
  return (
    <section aria-label="Terms and Privacy Policy update" className="surface-card animate-fade space-y-3 rounded-card p-4">
      <NoticeText text={HOUSEHOLD_NOTICE.existingUsers} />
      <Button variant="neutral" size="md" onClick={() => {
        try { window.localStorage.setItem(KEY, HOUSEHOLD_NOTICE_VERSION); } catch { /* It shows again next time. */ }
        setSeen(true);
      }}>OK</Button>
    </section>
  );
}

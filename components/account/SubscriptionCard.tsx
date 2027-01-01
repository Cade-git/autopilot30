"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetError } from "@/components/ui/Sheet";
import { SupportEmailLink } from "@/components/ui/SupportEmailLink";
import { postJson } from "@/lib/api";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { SUPPORT_EMAIL } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { cancelText, dateRow, FREE_PLAN, longDate, planName, resubscribeText, STORES, type PaidSubscription, type SubscriptionView } from "@/lib/subscription";

const row = "flex min-h-[52px] items-center justify-between gap-3 px-4 py-3";
const actionRow = `${row} w-full text-left font-semibold text-action`;
const note = "px-4 py-3 text-sm text-muted";

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={row}>
    <span className="text-muted">{label}</span>
    <span className="text-right font-semibold">{children}</span>
  </div>
);

export async function readSubscription(): Promise<SubscriptionView | null> {
  try {
    const res = await fetch("/api/subscription", { cache: "no-store", signal: AbortSignal.timeout(12_000) });
    return res.ok ? ((await res.json()) as SubscriptionView) : null;
  } catch {
    return null;
  }
}

/**
 * The plan, its price and its date, with Cancel right on it: one tap here and one to confirm.
 * `offline` is for demos, which have no account.
 */
export function SubscriptionCard({ offline = false }: { offline?: boolean }) {
  const [view, setView] = useState<SubscriptionView | "loading" | "failed">(offline ? { kind: "free", ended: false } : "loading");
  const [asking, setAsking] = useState<"cancel" | "resume" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => setView((await readSubscription()) ?? "failed"), []);
  useEffect(() => {
    if (offline) return;
    let gone = false;
    void readSubscription().then((v) => { if (!gone) setView(v ?? "failed"); });
    return () => { gone = true; };
  }, [offline]);
  // The rest of Settings fills in by itself once the phone is back online, so this does too.
  useEffect(() => {
    if (view !== "failed") return;
    const again = () => void load();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [view, load]);

  function ask(what: "cancel" | "resume") {
    setError(null);
    setDone(null);
    setAsking(what);
  }

  async function change(action: "cancel" | "resume") {
    setBusy(true);
    setError(null);
    const { status, data } = await postJson("/api/subscription", { action, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    setBusy(false);
    if (status !== 200) {
      return setError(`That didn't go through, so nothing has changed. Try again, or write to ${SUPPORT_EMAIL}.`);
    }
    const now = data.subscription as SubscriptionView;
    setView(now);
    setAsking(null);
    if (action === "cancel") {
      const until = now.kind === "paid" && now.endsOn ? `You'll keep access until ${longDate(now.endsOn)}.` : "Your subscription has ended.";
      setDone(`Canceled. ${until} You won't be charged again.${data.emailed ? " We've emailed you a confirmation." : ""}`);
    } else {
      setDone(now.kind === "paid" && !now.endsOn ? "You're subscribed again." : "That subscription is already over, so it can't be restarted.");
    }
  }

  return (
    <>
      {view === "loading" ? (
        <p role="status" className={note}>Loading your plan…</p>
      ) : view === "failed" ? (
        <div className={note}>
          <p role="alert">We couldn&apos;t load your plan. Check your connection, or write to <SupportEmailLink />.</p>
          <button type="button" onClick={() => { setView("loading"); void load(); }} className="min-h-11 font-semibold text-action">Try again</button>
        </div>
      ) : view.kind === "free" ? (
        <>
          <p className={note}>{FREE_PLAN}</p>
          {isPaywallEnabled() && !offline && (
            <Link href="/#price" className={actionRow}>{view.ended ? "Resubscribe" : "See the plans"}<ChevronRight size={18} aria-hidden /></Link>
          )}
        </>
      ) : (
        <Paid s={view} ask={ask} />
      )}
      {done && <p role="status" className={note}>{done}</p>}
      <Link href="/refunds" className={`${row} font-semibold`}>Request a refund<ChevronRight size={18} className="shrink-0 text-muted" aria-hidden /></Link>
      <p className={note}>
        {isPaywallEnabled() ? REFUND_PROMISE : <>Billing question? Write to <SupportEmailLink />.</>}
      </p>

      {asking && typeof view === "object" && view.kind === "paid" && (
        <Sheet title={asking === "cancel" ? "Cancel subscription?" : "Resubscribe?"} onClose={() => setAsking(null)}>
          <p className="mb-4 text-muted">{asking === "cancel" ? cancelText(view) : resubscribeText(view)}</p>
          <div className="space-y-2">
            <SheetError>{error}</SheetError>
            <Button disabled={busy} onClick={() => void change(asking)}>
              {asking === "cancel" ? (busy ? "Canceling…" : "Cancel subscription") : busy ? "Resubscribing…" : "Resubscribe"}
            </Button>
            <Button variant="neutral" disabled={busy} onClick={() => setAsking(null)}>{asking === "cancel" ? "Keep my plan" : "Not now"}</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function Paid({ s, ask }: { s: PaidSubscription; ask: (what: "cancel" | "resume") => void }) {
  const date = dateRow(s);
  const store = s.store && STORES[s.store];
  return (
    <>
      <Fact label="Plan">{planName(s)}</Fact>
      {s.price && <Fact label="Price">{s.price}</Fact>}
      {date && <Fact label={date[0]}>{date[1]}</Fact>}
      {s.canManage && <CardAndInvoices />}
      {store ? (
        <>
          <p className={note}>You subscribed through {store.name}, so {store.name} handles your payments and canceling.</p>
          <a href={store.url} target="_blank" rel="noopener noreferrer" className={actionRow}>
            Open {store.name} subscription settings<ChevronRight size={18} aria-hidden />
          </a>
        </>
      ) : !s.canChange ? (
        <p className={note}>
          {s.endsOn ? "Your subscription is canceled. You won't be charged again." : <>To cancel, write to <SupportEmailLink subject="Cancel my subscription" />.</>}
        </p>
      ) : s.endsOn ? (
        <button type="button" onClick={() => ask("resume")} className={actionRow}>Resubscribe</button>
      ) : (
        <button type="button" onClick={() => ask("cancel")} className={actionRow}>Cancel subscription</button>
      )}
    </>
  );
}

function CardAndInvoices() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function open() {
    setBusy(true);
    setFailed(false);
    const { status, data } = await postJson("/api/portal");
    if (status === 200 && typeof data.url === "string") return window.location.assign(data.url);
    setBusy(false);
    setFailed(true);
  }
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => void open()} className={actionRow}>{busy ? "Opening…" : "Card and invoices"}</button>
      {failed && <p role="alert" className="px-4 pb-3 text-sm text-streak-dark">That page didn&apos;t open. Please try again.</p>}
    </div>
  );
}

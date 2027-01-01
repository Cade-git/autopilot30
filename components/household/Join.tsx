"use client";

import { Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { postJson } from "@/lib/api";
import { cleanName, NAME_MAX, peopleOf } from "@/lib/household";
import { dropInvite, keepInvite, keptInvite, whyNot, WHY_NOT } from "@/lib/householdApi";
import { HOUSEHOLD_NOTICE, HOUSEHOLD_NOTICE_VERSION } from "@/lib/householdNotice";
import { useApp } from "@/lib/store";
import { AgreeBox, NoticeText, TermsGate } from "./Agreements";

type Invite = { token: string; from: string } | "none" | "gone" | "offline" | "closed" | null;

/** Where an invitation opens. It says who sent it and what the others will see, before anything is shared. */
export function Join() {
  const app = useApp();
  const router = useRouter();
  const [invite, setInvite] = useState<Invite>(null);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fresh = window.location.hash.slice(1);
    if (fresh) {
      keepInvite(fresh);
      window.history.replaceState(null, "", "/join");
    }
    const token = fresh || keptInvite();
    if (!token) return setInvite("none");
    void postJson("/api/household", { action: "peek", token }).then(({ status, data }) => {
      if (status === 200) return setInvite({ token, from: typeof data.name === "string" ? data.name : "" });
      if (status !== 404) return setInvite(data.error === "not_ready" ? "closed" : "offline");
      dropInvite();
      setInvite("gone");
    });
  }, []);

  const signedIn = !!app.accountUser;
  if (!invite || !app.checked) return <Skeleton />;

  if (typeof invite === "string") {
    return (
      <Shell title={invite === "closed" ? "Invitations aren't ready yet" : invite === "offline" ? "We couldn't open this invitation" : invite === "none" ? "Open your invitation again" : "This invitation doesn't work any more"}>
        <p className="text-muted">{invite === "closed" ? "Please open your link again later." : invite === "gone" ? WHY_NOT.invalid : invite === "none" ? "Tap the link you were sent once more." : "Check your connection, then try again."}</p>
        {invite === "offline"
          ? <Button className="mt-5" onClick={() => window.location.reload()}>Try again</Button>
          : <Link href={signedIn ? "/today" : "/"} className={`${buttonClass("outline")} mt-5`}>Go to EasyLean</Link>}
      </Shell>
    );
  }

  const from = invite.from || "Someone";
  // The quiz asked everybody with a plan. Somebody without one says it here; it is checked and not kept.
  const knownAge = app.state?.profile?.age;
  const years = knownAge ?? (/^\d{1,3}$/.test(age.trim()) ? Number(age) : 0);
  const ready = !!cleanName(name) && years > 0 && agreed;
  async function join() {
    if (typeof invite !== "object" || !invite) return;
    setBusy(true);
    setError(null);
    const { ok, data } = await app.changeHousehold("join", { token: invite.token, name: cleanName(name), age: years, agreed, notice: HOUSEHOLD_NOTICE_VERSION });
    if (!ok) {
      setBusy(false);
      return setError(whyNot(data));
    }
    dropInvite();
    router.replace("/household");
  }

  return (
    <Shell title={`${from} wants to cook for you`}>
      <p className="text-muted">See what&apos;s for dinner each night, how much is on your plate, and check off one shared grocery list together.</p>
      <Card className="mt-5 space-y-3 text-body-sm">
        <div>
          <h2 className="text-sm font-semibold">What people in this household see about you</h2>
          <p className="mt-1 text-muted">Your first name, your dinners and portion sizes, foods you avoid, whether you eat vegetarian, and groceries for your own meals.</p>
        </div>
        <div>
          <h2 className="text-sm font-semibold">Sharing your own meals is on by default</h2>
          <p className="mt-1 text-muted">You can turn it off on the Household page at any time.</p>
        </div>
        <div>
          <h2 className="text-sm font-semibold">What they never see</h2>
          <p className="mt-1 text-muted">Your weight, goal, calorie target, progress, or email.</p>
        </div>
        <p className="text-muted">You can leave at any time.</p>
      </Card>
      {signedIn && app.currentConsent !== true ? (
        <div className="mt-5"><TermsGate /></div>
      ) : signedIn ? (
        <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void join(); }}>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Your first name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} autoComplete="given-name" className="min-h-12 w-full rounded-control border border-line bg-surface px-3 text-base" />
          </label>
          {knownAge === undefined && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Your age</span>
              <input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" maxLength={3} autoComplete="off" className="min-h-12 w-full rounded-control border border-line bg-surface px-3 text-base" />
              <span className="mt-1 block text-sm text-muted">EasyLean is for adults 18 and older. We check this and don&apos;t save it.</span>
            </label>
          )}
          <NoticeText text={HOUSEHOLD_NOTICE.joinText} />
          <AgreeBox checked={agreed} onChange={setAgreed}>{HOUSEHOLD_NOTICE.joinCheckbox}</AgreeBox>
          {peopleOf(app.state ?? {}).length > 0 && <p className="text-sm text-muted">Your plan is set to cook for {peopleOf(app.state ?? {}).length + 1}. Joining turns that off, because {from} cooks these dinners.</p>}
          {error && <p role="alert" className="text-sm text-streak-dark">{error}</p>}
          <Button type="submit" disabled={busy || !ready}>{busy ? "One moment…" : `Join ${invite.from ? `${from}'s` : "this"} household`}</Button>
        </form>
      ) : (
        <div className="mt-5 space-y-2">
          <Link href="/signin?mode=signup&next=%2Fjoin" className={buttonClass()}>Create a free account to join</Link>
          <Link href="/signin?next=%2Fjoin" className="flex min-h-11 items-center justify-center font-semibold text-action">I already have an account</Link>
        </div>
      )}
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh max-w-md animate-fade px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(40px+env(safe-area-inset-top))]">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-brand-tint text-action"><Users size={24} aria-hidden /></span>
      <h1 className="mb-2 text-balance font-serif text-[32px] font-medium leading-[1.1] tracking-tight">{title}</h1>
      {children}
    </main>
  );
}

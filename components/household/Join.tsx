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
import { useApp } from "@/lib/store";

type Invite = { token: string; from: string } | "none" | "gone" | "offline" | null;

/** Where an invitation opens. It says who sent it and what the others will see, before anything is shared. */
export function Join() {
  const app = useApp();
  const router = useRouter();
  const [invite, setInvite] = useState<Invite>(null);
  const [name, setName] = useState("");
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
      if (status !== 404) return setInvite("offline");
      dropInvite();
      setInvite("gone");
    });
  }, []);

  const signedIn = !!app.accountUser;
  if (!invite || !app.checked) return <Skeleton />;

  if (typeof invite === "string") {
    return (
      <Shell title={invite === "offline" ? "We couldn't open this invitation" : invite === "none" ? "Open your invitation again" : "This invitation doesn't work any more"}>
        <p className="text-muted">{invite === "gone" ? WHY_NOT.invalid : invite === "none" ? "Tap the link you were sent once more." : "Check your connection, then try again."}</p>
        {invite === "offline"
          ? <Button className="mt-5" onClick={() => window.location.reload()}>Try again</Button>
          : <Link href={signedIn ? "/today" : "/"} className={`${buttonClass("outline")} mt-5`}>Go to EasyLean</Link>}
      </Shell>
    );
  }

  const from = invite.from || "Someone";
  async function join() {
    if (typeof invite !== "object" || !invite) return;
    setBusy(true);
    setError(null);
    const { ok, data } = await app.changeHousehold("join", { token: invite.token, name: cleanName(name) });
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
      <Card className="mt-5 space-y-3 text-[15px]">
        <div>
          <h2 className="text-sm font-semibold">What people in this household see about you</h2>
          <p className="mt-1 text-muted">Your first name, your dinners and portion sizes, foods you avoid, whether you eat vegetarian, and groceries for your own meals. You can turn off the groceries.</p>
        </div>
        <div>
          <h2 className="text-sm font-semibold">What they never see</h2>
          <p className="mt-1 text-muted">Your weight, goal, calorie target, progress, or email.</p>
        </div>
        <p className="text-muted">You can leave at any time.</p>
      </Card>
      {signedIn ? (
        <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); if (cleanName(name) && !busy) void join(); }}>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Your first name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} autoComplete="given-name" className="min-h-12 w-full rounded-control border border-line bg-surface px-3 text-base" />
          </label>
          {peopleOf(app.state ?? {}).length > 0 && <p className="text-sm text-muted">Your plan is set to cook for {peopleOf(app.state ?? {}).length + 1}. Joining turns that off, because {from} cooks these dinners.</p>}
          {error && <p role="alert" className="text-sm text-streak-dark">{error}</p>}
          <Button type="submit" disabled={busy || !cleanName(name)}>{busy ? "One moment…" : `Join ${invite.from ? `${from}'s` : "this"} household`}</Button>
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

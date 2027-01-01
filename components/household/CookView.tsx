"use client";

import { Check, ChevronDown, Copy, Send } from "lucide-react";
import { useState } from "react";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Collapse } from "@/components/ui/Collapse";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { SwitchRow } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { APP_NAME } from "@/lib/config";
import { formatShortDate, toDateKey } from "@/lib/dates";
import { cleanName, householdSize, nameOf, NAME_MAX, needsOf, peopleOf, PLATES } from "@/lib/household";
import { whyNot } from "@/lib/householdApi";
import type { HouseholdView } from "@/lib/householdView";
import { DISLIKE_CHIPS, dislikeLabel } from "@/lib/logic/foodPrefs";
import { shareOrCopy } from "@/lib/sharePlan";
import { HOUSEHOLD_NOTICE, HOUSEHOLD_NOTICE_VERSION, householdSharingOpen } from "@/lib/householdNotice";
import { useApp } from "@/lib/store";
import type { Household, HouseholdPerson } from "@/lib/types";
import { AgreeBox, NoticeText, TermsGate } from "./Agreements";
import { SizePicker } from "./SizePicker";

const INPUT = "min-h-11 w-full rounded-control border border-line bg-surface px-3 text-base";
const inviteText = (url: string) => `See what's for dinner and share one grocery list with me on ${APP_NAME}: ${url}`;

export function CookView({ view }: { view: HouseholdView | "not_ready" | null }) {
  const app = useApp();
  const toast = useToast();
  const state = app.state!;
  const household = state.household;
  const size = householdSize(state);
  const save = (patch: Partial<Household>) => app.setHousehold({ people: [], ...household, ...patch });
  const edit = (id: string, patch: Partial<HouseholdPerson>) => save({ people: peopleOf(state).map((p) => (p.id === id ? { ...p, ...patch } : p)) });

  return (
    <>
      <header>
        <h1 className="screen-title">Who&apos;s eating?</h1>
        <p className="mt-1 text-body-sm text-muted">Dinners and groceries follow. Your own calories stay the same.</p>
      </header>
      <Card className="space-y-3">
        <h2 className="text-base font-semibold">I cook dinner for</h2>
        <SizePicker value={size} onChange={(n) => { if (!app.setHouseholdSize(n)) toast("Take off somebody who joined first."); }} />
        <p role="status" className="text-sm text-muted">{size === 1 ? "Groceries are for you only." : `Every dinner and your grocery list are for ${size} people.`}</p>
      </Card>
      {peopleOf(state).map((person) => <Person key={`${person.id}-${!!person.permitted}`} person={person} view={view} onEdit={(patch) => edit(person.id, patch)} />)}
      {size > 1 && (
        <Card className="!py-2">
          <h2 className="pt-2 text-base font-semibold">Also cook for everyone</h2>
          <div className="divide-y divide-line">
            <SwitchRow label="Breakfast" checked={!!household?.breakfast} onChange={(on) => save({ breakfast: on || undefined })} />
            <SwitchRow label="Lunch" checked={!!household?.lunch} onChange={(on) => save({ lunch: on || undefined })} />
          </div>
          <p className="pb-2 text-sm text-muted">Off means everyone sorts out their own.</p>
        </Card>
      )}
      {(size > 1 || household?.invited) && <EndHousehold />}
    </>
  );
}

function Person({ person, view, onEdit }: { person: HouseholdPerson; view: HouseholdView | "not_ready" | null; onEdit: (patch: Partial<HouseholdPerson>) => void }) {
  const app = useApp();
  const state = app.state!;
  const joined = state.linked?.[person.id];
  const [name, setName] = useState(person.name);
  const label = nameOf(state, person);
  const needs = needsOf(state, person);
  const summary = summaryOf(needs);
  return (
    <Card className="space-y-3">
      {joined ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-base font-semibold">{label}</h2>
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-action"><Check size={16} strokeWidth={2.75} aria-hidden /> Joined</span>
        </div>
      ) : !person.permitted ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{label}</h2>
          <RemovePerson person={person} label={label} />
        </div>
      ) : (
        <div>
        <div className="mb-1.5 flex items-center justify-between gap-3"><label htmlFor={`name-${person.id}`} className="text-sm font-medium">First name</label><RemovePerson person={person} label={label} /></div>
          <input id={`name-${person.id}`} value={name} placeholder={label} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setName(e.target.value)} onBlur={() => { const clean = cleanName(name); setName(clean); if (clean !== person.name) onEdit({ name: clean }); }} className={INPUT} />
        </div>
      )}
      {joined && Object.keys(joined.dinners).length > 0 ? (
        <p className="text-sm text-muted">{label}&apos;s plate follows their own plan.{summary && ` ${summary}.`}</p>
      ) : (
        <div>
          <p className="mb-1.5 text-sm font-medium">Plate size</p>
          <SlidingPills items={PLATES} value={person.plate} onChange={(plate) => onEdit({ plate })} layoutId={`plate-${person.id}`} ariaLabel={`${label}'s plate size`} role="radiogroup" className="w-full" itemClassName="min-w-0 px-1 text-body-sm" />
          <p className="mt-1.5 text-sm text-muted">Standard serving size, not a diet plan.</p>
        </div>
      )}
      {!joined && person.permitted && <Foods value={person} label={label} summary={summary} onChange={onEdit} />}
      {!joined && !person.permitted && <AddPerson label={label} onAdd={onEdit} />}
      <Invite person={person} label={label} joined={!!joined} view={view} />
    </Card>
  );
}

type Needs = Pick<HouseholdPerson, "avoid" | "vegetarian">;

function Foods({ value, label, summary, onChange }: { value: Needs; label: string; summary: string; onChange: (patch: Partial<Needs>) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
        <span className="min-w-0"><span className="block text-sm font-medium">Foods to avoid</span><span className="block truncate text-sm text-muted">{summary || "Eats everything"}</span></span>
        <ChevronDown size={18} className={`shrink-0 text-muted transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <AllergenNote />
      <Collapse open={open}>
        <div className="flex flex-wrap gap-2 py-1 pt-3">
          <Chip on={!!value.vegetarian} label="Vegetarian" onClick={() => onChange({ vegetarian: !value.vegetarian || undefined })} />
          {DISLIKE_CHIPS.map(({ id, label: food }) => (
            <Chip key={id} on={value.avoid.includes(id)} label={`No ${food.toLowerCase()}`} onClick={() => onChange({ avoid: value.avoid.includes(id) ? value.avoid.filter((a) => a !== id) : [...value.avoid, id] })} />
          ))}
        </div>
        <p className="pt-1 text-sm text-muted">We pick dinners that fit everyone. When one can&apos;t, {label} gets a side swap.</p>
      </Collapse>
    </div>
  );
}

const summaryOf = ({ avoid, vegetarian }: Needs) => [...(vegetarian ? ["Vegetarian"] : []), ...avoid.map((a) => `No ${dislikeLabel(a).toLowerCase()}`)].join(", ");

/** Until the box is checked, what is typed here stays on this screen: nothing is saved, planned or sent. */
function AddPerson({ label, onAdd }: { label: string; onAdd: (patch: Partial<HouseholdPerson>) => void }) {
  const [name, setName] = useState("");
  const [needs, setNeeds] = useState<Needs>({ avoid: [] });
  const [allowed, setAllowed] = useState(false);
  return (
    <form className="space-y-3 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); if (allowed) onAdd({ ...needs, name: cleanName(name), permitted: true }); }}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">First name</span>
        <input value={name} placeholder={label} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setName(e.target.value)} className={INPUT} />
      </label>
      <Foods value={needs} label={cleanName(name) || label} summary={summaryOf(needs)} onChange={(patch) => setNeeds((now) => ({ ...now, ...patch }))} />
      <AgreeBox checked={allowed} onChange={setAllowed}>I have permission to add this person&apos;s name and food preferences.</AgreeBox>
      <Button type="submit" variant="outline" size="md" className="w-full" disabled={!allowed}>Add {cleanName(name) || "this person"}</Button>
    </form>
  );
}

function RemovePerson({ person, label }: { person: HouseholdPerson; label: string }) {
  const app = useApp();
  const toast = useToast();
  return <button type="button" aria-label={`Remove ${label}`} className="-my-2 min-h-11 px-2 text-sm font-semibold text-muted" onClick={() => void app.removePerson(person.id).then((ok) => { if (!ok) toast("That didn't work. Check your connection and try again."); })}>Remove</button>;
}

function EndHousehold() {
  const app = useApp();
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  async function end() {
    if (!sure) return setSure(true);
    setBusy(true);
    const ok = await app.endHousehold();
    setBusy(false);
    setSure(false);
    toast(ok ? "Household ended. Dinners and groceries are for you only." : "That didn't work. Check your connection and try again.");
  }
  return (
    <Card className="space-y-2">
      <h2 className="text-base font-semibold">End household</h2>
      <p className="text-sm text-muted">{sure ? "Sharing stops for everyone, and the names and foods you added are deleted. Your account and your plan stay." : "Go back to cooking for yourself. This doesn't delete your account."}</p>
      <div className="flex gap-2">
        {sure && <Button variant="neutral" size="md" onClick={() => setSure(false)}>Keep it</Button>}
        <Button variant="outline" size="md" disabled={busy} className={sure ? "!text-streak-dark" : ""} onClick={() => void end()}>{busy ? "One moment…" : "End household"}</Button>
      </div>
    </Card>
  );
}

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`press min-h-11 rounded-full border px-4 text-body-sm font-medium ${on ? "border-action bg-pale text-link" : "border-line bg-surface text-ink"}`}>{label}</button>
  );
}

/** Link, open link, or joined. The link itself is only shown once, right after it is made. */
function Invite({ person, label, joined, view }: { person: HouseholdPerson; label: string; joined: boolean; view: HouseholdView | "not_ready" | null }) {
  const app = useApp();
  const toast = useToast();
  const me = app.state!.household?.me ?? "";
  const [mine, setMine] = useState(me);
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Before the first link: the current Terms, then what is shared. */
  const [asking, setAsking] = useState(false);
  const [optIn, setOptIn] = useState(false);
  if (!app.accountUser || view === "not_ready" || !view) return null;
  const pending = view.invites.find((i) => i.person === person.id);
  if (!joined && !pending && !householdSharingOpen()) return null;
  const oldTerms = app.currentConsent !== true;
  const { optedIn } = view;

  async function send(link: string) {
    const result = await shareOrCopy(inviteText(link), `Join me on ${APP_NAME}`);
    toast(result === "copied" ? "Link copied. Paste it in a text." : result === "shared" ? "Invitation shared." : "Copy the link below and send it.");
  }
  async function invite() {
    const clean = cleanName(mine);
    if (oldTerms || (!optedIn && !optIn)) return setAsking(true);
    if (!clean) return setNaming(true);
    setBusy(true);
    setError(null);
    if (clean !== me) app.setHousehold({ ...app.state!.household!, me: clean });
    const { ok, data } = await app.changeHousehold("invite", { person: person.id, agreed: optIn, notice: HOUSEHOLD_NOTICE_VERSION });
    setBusy(false);
    if (!ok) return setError(whyNot(data));
    setNaming(false);
    setAsking(false);
    const link = `${window.location.origin}/join#${String(data.token)}`;
    setUrl(link);
    await send(link);
  }
  async function remove() {
    if (joined && !sure) return setSure(true);
    setBusy(true);
    setError(null);
    const { ok, data } = await app.changeHousehold("remove", { person: person.id });
    setBusy(false);
    setSure(false);
    if (!ok) return setError(whyNot(data));
    setUrl(null);
    toast(joined ? `${label} can't see your plan any more.` : "That link doesn't work any more.");
  }
  const quiet = "min-h-11 px-2 text-sm font-semibold text-muted";

  return (
    <div className="border-t border-line pt-2">
      {joined ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-sm text-muted">{sure ? `Take ${label} off? They stop seeing your dinners and list.` : `${label} sees your dinners and one shared grocery list.`}</p>
          <span className="flex shrink-0">{sure && <button type="button" className={quiet} onClick={() => setSure(false)}>Keep</button>}<button type="button" disabled={busy} className={`${quiet} ${sure ? "!text-streak-dark" : ""}`} onClick={() => void remove()}>Remove</button></span>
        </div>
      ) : (
        <div className="space-y-2">
          {asking && oldTerms && <TermsGate />}
          {asking && !oldTerms && !optedIn && (
            <section aria-label="Before you invite somebody" className="space-y-2">
              <NoticeText text={HOUSEHOLD_NOTICE.cookText} />
              <AgreeBox checked={optIn} onChange={setOptIn}>{HOUSEHOLD_NOTICE.cookCheckbox}</AgreeBox>
            </section>
          )}
          {naming && (
            <label className="block pt-1">
              <span className="mb-1.5 block text-sm font-medium">Your first name, so {label} knows who it&apos;s from</span>
              <input autoFocus value={mine} maxLength={NAME_MAX} autoComplete="given-name" onChange={(e) => setMine(e.target.value)} className={INPUT} />
            </label>
          )}
          {url && (
            <div className="flex items-center gap-2">
              <input readOnly aria-label="Invitation link" value={url} onFocus={(e) => e.target.select()} className={`${INPUT} min-w-0 text-muted`} />
              <Button variant="outline" size="md" className="!px-3" aria-label="Share or copy the link" onClick={() => void send(url)}><Copy size={18} aria-hidden /></Button>
            </div>
          )}
          {pending ? (
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <p className="text-sm text-muted">Link works once, until {formatShortDate(toDateKey(new Date(pending.expires)))}.</p>
              <span className="flex">
                {!url && <button type="button" disabled={busy} className={`${quiet} !text-action`} onClick={() => void invite()}>New link</button>}
                <button type="button" disabled={busy} className={quiet} onClick={() => void remove()}>Cancel link</button>
              </span>
            </div>
          ) : (
            <button type="button" disabled={busy || (naming && !cleanName(mine)) || (asking && (oldTerms || (!optedIn && !optIn)))} onClick={() => void invite()} className="flex min-h-11 items-center gap-2 text-left text-body-sm font-semibold text-action disabled:opacity-50">
              <Send size={16} className="shrink-0" aria-hidden /> {busy ? "One moment…" : `Invite ${label} to see dinners and the list`}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="pb-1 text-sm text-streak-dark">{error}</p>}
    </div>
  );
}

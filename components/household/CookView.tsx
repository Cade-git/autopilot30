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
import { useApp } from "@/lib/store";
import type { Household, HouseholdPerson } from "@/lib/types";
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
        <p className="mt-1 text-[15px] text-muted">Dinners and groceries follow. Your own calories stay the same.</p>
      </header>
      <Card className="space-y-3">
        <h2 className="text-base font-semibold">I cook dinner for</h2>
        <SizePicker value={size} onChange={(n) => { if (!app.setHouseholdSize(n)) toast("Take off somebody who joined first."); }} />
        <p role="status" className="text-sm text-muted">{size === 1 ? "Groceries are for you only." : `Every dinner and your grocery list are for ${size} people.`}</p>
      </Card>
      {peopleOf(state).map((person) => <Person key={person.id} person={person} view={view} onEdit={(patch) => edit(person.id, patch)} />)}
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
      {size > 1 && <AllergenNote />}
    </>
  );
}

function Person({ person, view, onEdit }: { person: HouseholdPerson; view: HouseholdView | "not_ready" | null; onEdit: (patch: Partial<HouseholdPerson>) => void }) {
  const app = useApp();
  const state = app.state!;
  const joined = state.linked?.[person.id];
  const [name, setName] = useState(person.name);
  const [open, setOpen] = useState(false);
  const label = nameOf(state, person);
  const needs = needsOf(state, person);
  const summary = [...(needs.vegetarian ? ["Vegetarian"] : []), ...needs.avoid.map((a) => `No ${dislikeLabel(a).toLowerCase()}`)].join(", ");
  return (
    <Card className="space-y-3">
      {joined ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-base font-semibold">{label}</h2>
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-action"><Check size={16} strokeWidth={2.75} aria-hidden /> Joined</span>
        </div>
      ) : (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">First name</span>
          <input value={name} placeholder={label} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setName(e.target.value)} onBlur={() => { const clean = cleanName(name); setName(clean); if (clean !== person.name) onEdit({ name: clean }); }} className={INPUT} />
        </label>
      )}
      {joined && Object.keys(joined.dinners).length > 0 ? (
        <p className="text-sm text-muted">{label}&apos;s plate follows their own plan.{summary && ` ${summary}.`}</p>
      ) : (
        <div>
          <p className="mb-1.5 text-sm font-medium">Plate size</p>
          <SlidingPills items={PLATES} value={person.plate} onChange={(plate) => onEdit({ plate })} layoutId={`plate-${person.id}`} ariaLabel={`${label}'s plate size`} role="radiogroup" className="w-full" itemClassName="min-w-0 px-1 text-[15px]" />
        </div>
      )}
      {!joined && (
        <div>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
            <span className="min-w-0"><span className="block text-sm font-medium">Foods to avoid</span><span className="block truncate text-sm text-muted">{summary || "Eats everything"}</span></span>
            <ChevronDown size={18} className={`shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
          <Collapse open={open}>
            <div className="flex flex-wrap gap-2 py-1">
              <Chip on={!!person.vegetarian} label="Vegetarian" onClick={() => onEdit({ vegetarian: !person.vegetarian || undefined })} />
              {DISLIKE_CHIPS.map(({ id, label: food }) => (
                <Chip key={id} on={person.avoid.includes(id)} label={`No ${food.toLowerCase()}`} onClick={() => onEdit({ avoid: person.avoid.includes(id) ? person.avoid.filter((a) => a !== id) : [...person.avoid, id] })} />
              ))}
            </div>
            <p className="pt-1 text-sm text-muted">We pick dinners that fit everyone. When one can&apos;t, {label} gets a side swap.</p>
          </Collapse>
        </div>
      )}
      <Invite person={person} label={label} joined={!!joined} view={view} />
    </Card>
  );
}

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`press min-h-11 rounded-full border px-4 text-[15px] font-medium ${on ? "border-action bg-pale text-link" : "border-line bg-surface text-ink"}`}>{label}</button>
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
  if (!app.accountUser || view === "not_ready" || !view) return null;
  const pending = view.invites.find((i) => i.person === person.id);

  async function send(link: string) {
    const result = await shareOrCopy(inviteText(link), `Join me on ${APP_NAME}`);
    toast(result === "copied" ? "Link copied. Paste it in a text." : result === "shared" ? "Invitation shared." : "Copy the link below and send it.");
  }
  async function invite() {
    const clean = cleanName(mine);
    if (!clean) return setNaming(true);
    setBusy(true);
    setError(null);
    if (clean !== me) app.setHousehold({ ...app.state!.household!, me: clean });
    const { ok, data } = await app.changeHousehold("invite", { person: person.id });
    setBusy(false);
    if (!ok) return setError(whyNot(data));
    setNaming(false);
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
            <button type="button" disabled={busy || (naming && !cleanName(mine))} onClick={() => void invite()} className="flex min-h-11 items-center gap-2 text-left text-[15px] font-semibold text-action disabled:opacity-50">
              <Send size={16} className="shrink-0" aria-hidden /> {busy ? "One moment…" : `Invite ${label} to see dinners and the list`}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="pb-1 text-sm text-streak-dark">{error}</p>}
    </div>
  );
}

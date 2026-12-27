"use client";

import { User } from "lucide-react";
import { useState } from "react";
import { ManageSubscription } from "@/components/account/ManageSubscription";
import { Sheet } from "@/components/ui/Sheet";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { CycleAdaptSheet } from "@/components/plan/CycleAdaptSheet";
import { SettingsGroup, SettingsRow, SettingsSection } from "@/components/settings/SettingsList";
import { Button } from "@/components/ui/Button";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { shortBuildId } from "@/lib/buildId";
import { APP_NAME, SITE_URL, SUPPORT_EMAIL } from "@/lib/config";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { isPaywallEnabled } from "@/lib/flags";
import { latestWeightKg, resolveWaterTargetOz } from "@/lib/logic/water";
import { WORKOUT_MODE_LABELS } from "@/lib/logic/workouts";
import { currentDayNumber } from "@/lib/plan";
import {
  NUTRITION_ROWS,
  PROFILE_GOAL_ROWS,
  SETTINGS_COPY,
  likesDislikesValue,
  planBadge,
  requestReviewPrompt,
  subscriptionRows,
} from "@/lib/settingsUi";
import { ensureShareRef } from "@/lib/sharePlan";
import { useApp } from "@/lib/store";
import { formatWeight } from "@/lib/units";

const PACE_LABEL = { gentle: "Gentle", steady: "Steady", faster: "Faster" } as const;
const DIET_LABEL = { standard: "Standard", no_pork: "No pork", vegetarian: "Vegetarian", microwave_only: "Microwave-only" } as const;

export default function SettingsPage() {
  return <AppScreen>{(state) => <Settings state={state} />}</AppScreen>;
}

function Settings({ state }: { state: ReadyState }) {
  const app = useApp();
  const { profile } = state;
  const demo = isDemo(state);
  const filming = isFilming(state);
  const quizDemo = demoSessionActive();
  const localOnly = demo || filming || quizDemo;
  const paywall = isPaywallEnabled();
  const billing = subscriptionRows(paywall);
  const [adaptOpen, setAdaptOpen] = useState(false);
  const day = currentDayNumber(profile.startDate, app.today);
  const badge = planBadge(paywall, app.planInterval);
  const initial = (app.accountEmail?.[0] ?? "E").toUpperCase();
  const water = state.waterTargetOz ?? resolveWaterTargetOz(null, latestWeightKg(state.logs, profile.startWeightKg, app.today));
  const remindersOn = typeof window !== "undefined" && typeof Notification !== "undefined" && Notification.permission === "granted";

  async function invite() {
    const url = `${SITE_URL}/?ref=${encodeURIComponent(ensureShareRef())}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: APP_NAME, url });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Share and clipboard can both be blocked; the row stays tappable.
    }
  }

  const goalValue = (id: string) => {
    if (id === "current-weight") return formatWeight(profile.startWeightKg, profile.units);
    if (id === "goal-weight") return formatWeight(profile.goalWeightKg, profile.units);
    if (id === "pace") return PACE_LABEL[profile.pace ?? "steady"];
    if (id === "steps") return (profile.dailyStepTarget ?? state.targets.stepTarget).toLocaleString("en-US");
    if (id === "calories") return `${state.targets.calorieTarget.toLocaleString("en-US")} kcal · ${state.targets.proteinFloorG} g`;
    return undefined;
  };

  const nutritionValue = (id: string) => {
    if (id === "diet") return DIET_LABEL[profile.dietPreference];
    if (id === "meals") return profile.mealsPerDay === 2 ? "2 + snack" : "3 + snack";
    if (id === "likes") return likesDislikesValue(state.foodLikes.length, state.foodDislikes.length);
    return undefined;
  };

  return (
    <>
      <h1 className="screen-title">Settings</h1>

      <div className="flex items-center gap-3 rounded-[22px] bg-surface p-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-pale text-lg font-semibold text-link" aria-hidden>
          {localOnly ? <User size={22} /> : initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold">{app.accountEmail && !localOnly ? app.accountEmail : localOnly ? "This device" : "Signed in"}</p>
          <p className="text-[13px] text-muted">
            {badge} · Day {day} of 30
          </p>
        </div>
      </div>

      <div className="mt-6">
        <SettingsGroup>
          <SettingsRow icon="invite" label={SETTINGS_COPY.inviteTitle} subtext={SETTINGS_COPY.inviteSubtext} onClick={() => void invite()} />
        </SettingsGroup>
      </div>

      <SettingsSection title={SETTINGS_COPY.profileGoals}>
        {PROFILE_GOAL_ROWS.map((row) => (
          <SettingsRow
            key={row.id}
            icon={row.icon}
            label={row.label}
            value={goalValue(row.id)}
            href={"href" in row ? row.href : null}
            chevron={row.id !== "calories"}
            onClick={row.id === "adapt" ? () => setAdaptOpen(true) : undefined}
          />
        ))}
      </SettingsSection>

      <SettingsSection title={SETTINGS_COPY.nutrition}>
        {NUTRITION_ROWS.map((row) => (
          <SettingsRow key={row.id} icon={row.icon} label={row.label} value={nutritionValue(row.id)} href={row.href} />
        ))}
      </SettingsSection>

      <SettingsSection title={SETTINGS_COPY.notifications}>
        <SettingsRow icon="reminders" label={SETTINGS_COPY.reminders} value={remindersOn ? "On" : "Off"} href="/settings/reminders" />
      </SettingsSection>

      <SettingsSection title={SETTINGS_COPY.healthWater}>
        <SettingsRow
          icon="water"
          label={SETTINGS_COPY.waterTarget}
          value={state.waterUnit === "cups" ? `${Number((water / 8).toFixed(1))} cups` : `${water} oz`}
          href="/settings/water"
        />
        <SettingsRow icon="workout" label={SETTINGS_COPY.workoutStyle} value={WORKOUT_MODE_LABELS[state.workoutMode]} href="/settings/workout" />
      </SettingsSection>

      <SettingsSection title={SETTINGS_COPY.subscriptionRefunds}>
        {billing.promise && <p className="px-4 py-3 text-sm text-muted">{billing.promise}</p>}
        <SettingsRow icon="plan" label={SETTINGS_COPY.plan} value={billing.planValue || badge} chevron={false} href={null} />
        {billing.showRefunds && <SettingsRow icon="refunds" label={SETTINGS_COPY.refunds} href="/refunds" />}
        {billing.showManage && state.access === "paid" && !localOnly && (
          <div className="divide-y divide-line">
            <ManageSubscription className="flex min-h-[52px] w-full items-center px-4 py-3 text-left text-[16px] font-medium text-ink active:bg-inset" />
          </div>
        )}
      </SettingsSection>

      <SettingsSection title={SETTINGS_COPY.support}>
        <SettingsRow icon="support" label={SETTINGS_COPY.contactSupport} href={`mailto:${SUPPORT_EMAIL}`} />
        <SettingsRow icon="rate" label={SETTINGS_COPY.rateApp} onClick={() => requestReviewPrompt()} />
        <SettingsRow icon="terms" label={SETTINGS_COPY.terms} href="/terms" />
        <SettingsRow icon="privacy" label={SETTINGS_COPY.privacy} href="/privacy" />
      </SettingsSection>

      <SettingsSection title={SETTINGS_COPY.account}>
        <SettingsRow
          icon="sync"
          label={SETTINGS_COPY.sync}
          value={app.lastSyncedAt ? `${SETTINGS_COPY.lastSynced} ${new Date(app.lastSyncedAt).toLocaleString()}` : localOnly ? "Stays on this device" : "Not yet"}
          chevron={false}
          href={null}
        />
        {!localOnly && app.accountEmail && <SignOutRow />}
        {!localOnly && app.accountEmail && (
          <SettingsRow icon="privacy" label={SETTINGS_COPY.deleteAccount} href="/settings/delete" destructive />
        )}
      </SettingsSection>

      <div className="px-1 pt-6">
        <Disclaimer />
      </div>
      <p className="px-1 pb-1 text-center text-[11px] text-muted">Build {shortBuildId()}</p>

      {adaptOpen && <CycleAdaptSheet state={state} today={app.today} onClose={() => setAdaptOpen(false)} />}
    </>
  );
}

function SignOutRow() {
  const app = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  async function signOut(force = false) {
    setBusy(true);
    const result = await app.signOut(force);
    if (result === "done") return window.location.assign("/");
    setBusy(false);
    if (result === "unsaved") setUnsaved(true);
    else toast(NO_CONNECTION);
  }

  return (
    <>
      <SettingsRow icon="support" label={SETTINGS_COPY.signOut} onClick={() => void signOut()} chevron={false} />
      {unsaved && (
        <Sheet title="Not everything is saved" onClose={() => setUnsaved(false)}>
          <p className="mb-4 text-muted">Some of what you logged on this device hasn&apos;t reached your account yet. Signing out now would lose it.</p>
          <div className="space-y-2">
            <Button onClick={() => setUnsaved(false)}>Stay signed in</Button>
            <Button variant="amber" disabled={busy} onClick={() => void signOut(true)}>Sign out anyway</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}

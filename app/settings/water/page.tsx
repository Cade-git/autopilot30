"use client";

import { useState } from "react";
import { NumberField } from "@/components/onboarding/NumberField";
import { SettingsSubpage } from "@/components/settings/SettingsSubpage";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { latestWeightKg, resolveWaterTargetOz, roundWaterTargetOz, WATER_TARGET_MAX_OZ, WATER_TARGET_MIN_OZ } from "@/lib/logic/water";
import { useApp } from "@/lib/store";

export default function WaterPage() {
  return <SettingsSubpage title="Water">{(state) => <Water state={state} />}</SettingsSubpage>;
}

function Water({ state }: { state: Parameters<Parameters<typeof SettingsSubpage>[0]["children"]>[0] }) {
  const app = useApp();
  const toast = useToast();
  const suggested = resolveWaterTargetOz(null, latestWeightKg(state.logs, state.profile.startWeightKg, app.today));
  const [waterTarget, setWaterTarget] = useState(String(state.waterTargetOz ?? suggested));

  return (
    <>
      <p className="font-semibold">Daily water target</p>
      <p className="text-sm text-muted">
        Suggested <span className="tabular-nums">{suggested} oz</span> from your weight. Optional — skipping never breaks your streak.
      </p>
      <Segmented
        label="Water unit"
        options={[["oz", "oz"], ["cups", "cups"]]}
        value={state.waterUnit}
        onChange={(waterUnit) => app.setWaterPrefs({ waterUnit })}
      />
      <NumberField
        label="Daily target"
        unit={state.waterUnit === "cups" ? "cups" : "oz"}
        value={state.waterUnit === "cups" ? String(Number(waterTarget) / 8) : waterTarget}
        onChange={(text) => {
          const n = Number(text);
          if (!Number.isFinite(n)) {
            setWaterTarget(text);
            return;
          }
          setWaterTarget(String(state.waterUnit === "cups" ? Math.round(n * 8) : Math.round(n)));
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          size="md"
          onClick={() => {
            const next = roundWaterTargetOz(Number(waterTarget) || suggested);
            setWaterTarget(String(next));
            app.setWaterPrefs({ waterTargetOz: next });
            toast("Water target saved.");
          }}
        >
          Save target
        </Button>
        <Button
          variant="neutral"
          size="md"
          onClick={() => {
            setWaterTarget(String(suggested));
            app.setWaterPrefs({ waterTargetOz: null });
            toast("Using the suggested target from your weight.");
          }}
        >
          Use suggested
        </Button>
      </div>
      <p className="text-xs text-muted">
        Targets stay between{" "}
        <span className="tabular-nums">
          {state.waterUnit === "cups" ? `${WATER_TARGET_MIN_OZ / 8} and ${WATER_TARGET_MAX_OZ / 8} cups` : `${WATER_TARGET_MIN_OZ} and ${WATER_TARGET_MAX_OZ} oz`}
        </span>
        .
      </p>
    </>
  );
}

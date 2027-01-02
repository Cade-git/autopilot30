"use client";

import { AnimatePresence } from "@/components/ui/motion";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PictureShareSheet } from "@/components/share/PictureShareSheet";
import { WeekDinnersCard } from "@/components/share/WeekDinnersCard";
import { todayShareRefUrl, warmPictureLibrary } from "@/lib/shareCard";
import type { DailyPlan } from "@/lib/types";
import { weekDinners, weekDinnersText, withPhotosLoaded } from "@/lib/weekDinners";

/** The picture of a week's dinners, ready to send. Loaded when somebody asks for it. */
export function WeekDinnersSheet({ open, plan, fromDay, onClose }: { open: boolean; plan: DailyPlan[]; fromDay: number; onClose: () => void }) {
  const [data] = useState(() => weekDinners(plan, fromDay));
  const [link] = useState(() => todayShareRefUrl());
  // Alongside the photos, not after them.
  useEffect(warmPictureLibrary, []);
  return createPortal(
    <AnimatePresence>
      {open && (
        <PictureShareSheet
          title="Share this week's dinners"
          data={data}
          Card={WeekDinnersCard}
          prepare={withPhotosLoaded}
          text={weekDinnersText(link)}
          filename="easylean-dinners.png"
          link={link}
          onClose={onClose}
        />
      )}
    </AnimatePresence>,
    document.body,
  );
}

"use client";

import { Share } from "lucide-react";
import { AnimatePresence } from "@/components/ui/motion";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PictureShareSheet } from "@/components/share/PictureShareSheet";
import { TodayShareCard } from "@/components/share/TodayShareCard";
import { SHARE_CARD_HEADLINE, type TodayShareData } from "@/lib/shareCard";
import { OPEN_SHARE_EVENT } from "@/lib/shareEvent";
import { useTodayShareData } from "@/lib/useTodayShareData";
import "./share-today.css";

function shareText(data: TodayShareData): string {
  return `${SHARE_CARD_HEADLINE} ${data.refUrl}`;
}

/** Opens a scaled preview of the 1080×1920 card, then shares or downloads the PNG. `iconOnly` is for the top bar. */
export function ShareTodayButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const { data, isShareHidden } = useTodayShareData();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_SHARE_EVENT, show);
    return () => window.removeEventListener(OPEN_SHARE_EVENT, show);
  }, []);

  if (isShareHidden || !data) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={iconOnly ? "Share today" : undefined}
        className={iconOnly ? "grid size-11 place-items-center rounded-full text-ink" : "share-today-entry"}
      >
        <Share size={iconOnly ? 20 : 18} aria-hidden />
        {!iconOnly && "Share"}
      </button>

      {/* The top bar is a layer of its own, which would keep a fixed sheet inside it. */}
      {createPortal(
        <AnimatePresence>
          {open && <PictureShareSheet title="Share today's plan" data={data} Card={TodayShareCard} text={shareText(data)} onClose={() => setOpen(false)} />}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

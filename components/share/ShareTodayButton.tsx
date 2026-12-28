"use client";

import { Share } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TodayShareCard } from "@/components/share/TodayShareCard";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import {
  SHARE_CARD_HEADLINE,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  shareCardImage,
  type ShareCardResult,
} from "@/lib/shareCard";
import { useTodayShareData } from "@/lib/useTodayShareData";

function statusCopy(result: ShareCardResult | null): string | null {
  if (result === "downloaded") return "Image saved.";
  if (result === "failed") return "Could not share the image.";
  return null;
}

/** Opens a scaled preview of the 1080×1920 card, then shares or downloads the PNG. */
export function ShareTodayButton() {
  const { data, isShareHidden } = useTodayShareData();
  const exportRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ShareCardResult | null>(null);
  const [scale, setScale] = useState(320 / SHARE_CARD_WIDTH);

  useEffect(() => {
    if (!open) return;
    const node = previewRef.current;
    if (!node) return;
    const update = () => setScale(Math.max(0.2, node.clientWidth / SHARE_CARD_WIDTH));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open]);

  if (isShareHidden || !data) return null;

  async function share() {
    const node = exportRef.current?.querySelector("[data-today-share-card]");
    if (!(node instanceof HTMLElement) || !data) return;
    setBusy(true);
    setStatus(null);
    const result = await shareCardImage(node, {
      text: SHARE_CARD_HEADLINE,
      url: data.refUrl,
    });
    setBusy(false);
    if (result === "cancelled" || result === "shared") {
      setStatus(null);
      if (result === "shared") setOpen(false);
      return;
    }
    setStatus(result);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStatus(null);
          setOpen(true);
        }}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold text-action"
      >
        <Share size={18} aria-hidden />
        Share today
      </button>

      {open && (
        <>
          <div
            ref={exportRef}
            aria-hidden
            style={{
              position: "fixed",
              left: 0,
              top: 0,
              width: SHARE_CARD_WIDTH,
              height: SHARE_CARD_HEIGHT,
              transform: "translateX(-120%)",
              pointerEvents: "none",
              zIndex: -1,
            }}
          >
            <TodayShareCard data={data} />
          </div>

          <Sheet title="Share today" onClose={() => setOpen(false)}>
            <div ref={previewRef} className="mx-auto w-full max-w-[358px] overflow-hidden rounded-card bg-page">
              <div
                style={{
                  width: SHARE_CARD_WIDTH * scale,
                  height: SHARE_CARD_HEIGHT * scale,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: SHARE_CARD_WIDTH,
                    height: SHARE_CARD_HEIGHT,
                    transform: `scale(${scale})`,
                    transformOrigin: "top left",
                  }}
                >
                  <TodayShareCard data={data} />
                </div>
              </div>
            </div>
            <Button className="mt-4" disabled={busy} onClick={() => void share()}>
              <Share size={18} aria-hidden />
              {busy ? "Preparing…" : "Share"}
            </Button>
            {statusCopy(status) && (
              <p className="mt-2 text-center text-sm text-muted" role="status">
                {statusCopy(status)}
              </p>
            )}
          </Sheet>
        </>
      )}
    </>
  );
}

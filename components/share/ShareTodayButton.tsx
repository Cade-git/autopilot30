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
  renderShareCardBlob,
  shareOrDownloadBlob,
  type ShareCardResult,
  type TodayShareData,
} from "@/lib/shareCard";
import { useTodayShareData } from "@/lib/useTodayShareData";

function statusCopy(result: ShareCardResult | null): string | null {
  if (result === "downloaded") return "Image saved.";
  if (result === "failed") return "Could not share the image.";
  return null;
}

function shareText(data: TodayShareData): string {
  return `${SHARE_CARD_HEADLINE} ${data.refUrl}`;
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
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preparing, setPreparing] = useState(false);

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

  useEffect(() => {
    if (!open || !data) {
      setBlob(null);
      setPreparing(false);
      return;
    }
    let cancelled = false;
    setBlob(null);
    setPreparing(true);
    const frame = window.requestAnimationFrame(() => {
      const node = exportRef.current?.querySelector("[data-today-share-card]");
      if (!(node instanceof HTMLElement)) {
        if (!cancelled) {
          setPreparing(false);
          setStatus("failed");
        }
        return;
      }
      void renderShareCardBlob(node).then((next) => {
        if (cancelled) return;
        setBlob(next);
        setPreparing(false);
        if (!next) setStatus("failed");
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [open, data]);

  if (isShareHidden || !data) return null;

  function share() {
    if (!blob || !data || preparing) return;
    setBusy(true);
    setStatus(null);
    // Keep navigator.share on this tap: the PNG is already cached.
    void shareOrDownloadBlob(blob, { text: shareText(data) }).then((result) => {
      setBusy(false);
      if (result === "cancelled" || result === "shared") {
        setStatus(null);
        if (result === "shared") setOpen(false);
        return;
      }
      setStatus(result);
    });
  }

  const shareDisabled = preparing || busy || !blob;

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
            <Button className="mt-4" disabled={shareDisabled} onClick={share}>
              <Share size={18} aria-hidden />
              {preparing ? "Preparing…" : "Share"}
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

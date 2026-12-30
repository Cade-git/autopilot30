"use client";

import { Share, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TodayShareCard } from "@/components/share/TodayShareCard";
import { spring } from "@/components/ui/springs";
import {
  SHARE_CARD_HEADLINE,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  renderShareCardBlob,
  shareOrDownloadBlob,
  type ShareCardResult,
  type TodayShareData,
} from "@/lib/shareCard";
import { OPEN_SHARE_EVENT } from "@/lib/shareEvent";
import { useTodayShareData } from "@/lib/useTodayShareData";
import "./share-today.css";

function statusCopy(result: ShareCardResult | null): string | null {
  if (result === "downloaded") return "Image saved.";
  if (result === "failed") return "Could not share the image.";
  return null;
}

function shareText(data: TodayShareData): string {
  return `${SHARE_CARD_HEADLINE} ${data.refUrl}`;
}

/** Opens a scaled preview of the 1080×1920 card, then shares or downloads the PNG. */
export function ShareTodayButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const { data, isShareHidden } = useTodayShareData();
  const exportRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ShareCardResult | null>(null);
  const [scale, setScale] = useState(320 / SHARE_CARD_WIDTH);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preparing, setPreparing] = useState(false);
  const reduce = useReducedMotion();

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

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    const show = () => {
      setStatus(null);
      setOpen(true);
    };
    window.addEventListener(OPEN_SHARE_EVENT, show);
    return () => window.removeEventListener(OPEN_SHARE_EVENT, show);
  }, []);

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
        aria-label="Share"
        className={iconOnly ? "grid size-11 place-items-center rounded-full text-ink" : "share-today-entry"}
      >
        <Share size={iconOnly ? 20 : 18} aria-hidden />
        {!iconOnly && "Share"}
      </button>

      {/* The top bar is a layer of its own, which would keep a fixed sheet inside it. */}
      {createPortal(<>

      {open && (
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
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            className="share-today-overlay"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={reduce ? { duration: 0 } : spring}
            onClick={() => setOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Share today's plan"
              className="share-today-sheet"
              initial={reduce ? false : { opacity: 0, transform: "translateY(28px)" }}
              animate={{ opacity: 1, transform: "translateY(0px)" }}
              exit={reduce ? undefined : { opacity: 0, transform: "translateY(28px)" }}
              transition={reduce ? { duration: 0 } : spring}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="share-today-grabber" />
              <div className="share-today-sheet-head">
                <h2 className="share-today-sheet-title">Share today&apos;s plan</h2>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="share-today-close">
                  <X size={22} aria-hidden />
                </button>
              </div>
              <div ref={previewRef} className="share-today-preview">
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
              <button type="button" className="share-today-primary" disabled={shareDisabled} onClick={share}>
                {preparing ? <span className="share-today-spinner" aria-hidden /> : <Share size={18} aria-hidden />}
                {preparing ? "Preparing…" : "Share"}
              </button>
              {statusCopy(status) && (
                <p className="mt-2 text-center text-sm text-muted" role="status">
                  {statusCopy(status)}
                </p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </>, document.body)}
    </>
  );
}

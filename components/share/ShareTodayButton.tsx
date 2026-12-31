"use client";

import { Share, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "@/components/ui/motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TodayShareCard } from "@/components/share/TodayShareCard";
import { Button } from "@/components/ui/Button";
import { spring } from "@/components/ui/springs";
import { useModalDialog } from "@/components/ui/useModalDialog";
import {
  PictureLibraryError,
  SHARE_CARD_HEADLINE,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  renderShareCardBlob,
  shareOrDownloadBlob,
  type ShareCardResult,
  type TodayShareData,
} from "@/lib/shareCard";
import { OPEN_SHARE_EVENT } from "@/lib/shareEvent";
import { reloadIfOutdated } from "@/lib/update";
import { useTodayShareData } from "@/lib/useTodayShareData";
import "./share-today.css";

/** "connection": the picture library, which comes with the first share, could not be fetched. */
type ShareStatus = ShareCardResult | "connection";

function statusCopy(result: ShareStatus | null): string | null {
  if (result === "connection") return "Sharing needs a connection. Check yours, then tap Share again.";
  if (result === "downloaded") return "Image saved.";
  if (result === "failed") return "Could not share the image.";
  return null;
}

function shareText(data: TodayShareData): string {
  return `${SHARE_CARD_HEADLINE} ${data.refUrl}`;
}

function ShareDialog({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useModalDialog();
  const reduce = useReducedMotion();
  const transition = reduce ? { duration: 0 } : spring;
  return (
    <motion.dialog
      ref={ref}
      aria-label="Share today's plan"
      className="share-today-overlay"
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduce ? undefined : { opacity: 0 }}
      transition={transition}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={onClose}
    >
      <motion.div
        className="share-today-sheet"
        initial={reduce ? false : { opacity: 0, transform: "translateY(28px)" }}
        animate={{ opacity: 1, transform: "translateY(0px)" }}
        exit={reduce ? undefined : { opacity: 0, transform: "translateY(28px)" }}
        transition={transition}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </motion.div>
    </motion.dialog>
  );
}

/** Opens a scaled preview of the 1080×1920 card, then shares or downloads the PNG. `iconOnly` is for the top bar. */
export function ShareTodayButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const { data, isShareHidden } = useTodayShareData();
  const exportRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ShareStatus | null>(null);
  const [scale, setScale] = useState(320 / SHARE_CARD_WIDTH);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    const node = previewRef.current;
    if (!node) return;
    const update = () => setScale(node.clientWidth / SHARE_CARD_WIDTH);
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
      const failed = (error: unknown) => {
        if (!(error instanceof PictureLibraryError)) return "failed" as const;
        void reloadIfOutdated(); // the file may be gone because this page is of an older release
        return "connection" as const;
      };
      void renderShareCardBlob(node).then((next) => next ?? ("failed" as const), failed).then((next) => {
        if (cancelled) return;
        setPreparing(false);
        if (typeof next === "string") setStatus(next);
        else setBlob(next);
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [open, data, attempt]);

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
    if (!data || preparing) return;
    setStatus(null);
    if (!blob) return setAttempt(attempt + 1); // the picture could not be made: try again
    setBusy(true);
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

  const shareDisabled = preparing || busy || (!blob && !status);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStatus(null);
          setOpen(true);
        }}
        aria-label={iconOnly ? "Share today" : undefined}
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
          <ShareDialog onClose={() => setOpen(false)}>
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
            {/* The answer to the tap has its own line above the button, so it is always in view and moves nothing. */}
            <div className="share-today-foot">
              <p className="share-today-status" role="status">{statusCopy(status)}</p>
              <Button disabled={shareDisabled} onClick={share}>
                {preparing ? <span className="share-today-spinner" aria-hidden /> : <Share size={18} aria-hidden />}
                {preparing ? "Preparing…" : "Share"}
              </Button>
            </div>
          </ShareDialog>
        )}
      </AnimatePresence>
      </>, document.body)}
    </>
  );
}

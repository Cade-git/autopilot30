"use client";

import { Share, X } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { spring } from "@/components/ui/springs";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { slideOut, usePullDown } from "@/components/ui/usePullDown";
import {
  PictureLibraryError,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  renderShareCardBlob,
  shareOrDownloadBlob,
  type ShareCardResult,
} from "@/lib/shareCard";
import { reloadIfOutdated } from "@/lib/update";
import "./share-today.css";

/** "connection": the picture library, which comes with the first share, could not be fetched. */
type ShareStatus = ShareCardResult | "connection" | "link" | "no-link";

function statusCopy(result: ShareStatus | null): string | null {
  if (result === "connection") return "Sharing needs a connection. Check yours, then tap Share again.";
  if (result === "downloaded") return "Image saved.";
  if (result === "failed") return "Could not share the image.";
  if (result === "link") return "Link copied.";
  if (result === "no-link") return "Couldn't copy the link.";
  return null;
}

function ShareDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useModalDialog();
  const sheet = useRef<HTMLDivElement>(null);
  const pullDown = usePullDown(sheet, () => {
    if (sheet.current) slideOut(sheet.current);
    onClose();
  });
  const reduce = useReducedMotion();
  const transition = reduce ? { duration: 0 } : spring;
  // The page takes no taps until the sheet has gone, so it goes faster than it came: a spring takes half a second to rest.
  const exit = { opacity: 0, transition: { duration: 0.14, ease: "easeOut" as const } };
  return (
    <motion.dialog
      ref={ref}
      aria-label={title}
      className="share-today-overlay"
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduce ? undefined : exit}
      transition={transition}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={onClose}
    >
      <motion.div
        ref={sheet}
        className="share-today-sheet"
        initial={reduce ? false : { opacity: 0, transform: "translateY(28px)" }}
        animate={{ opacity: 1, transform: "translateY(0px)" }}
        exit={reduce ? undefined : { ...exit, transform: "translateY(28px)" }}
        transition={transition}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="share-today-head" {...pullDown}>
          <div className="share-today-grabber" aria-hidden />
          <div className="flex items-center justify-between gap-2">
            <h2 tabIndex={-1} data-dialog-title="" className="font-serif text-lg font-medium tracking-[-0.03em] outline-none">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="btn-sheen -mr-1 grid size-11 shrink-0 place-items-center rounded-full border border-line text-muted">
              <X size={22} aria-hidden />
            </button>
          </div>
        </div>
        {children}
      </motion.div>
    </motion.dialog>
  );
}

interface Props<T> {
  title: string;
  /** What the card shows. Keep the same object while the sheet is open: a new one makes the picture again. */
  data: T;
  /** A 1080×1920 card with `data-share-card` on its own element. */
  Card: ComponentType<{ data: T }>;
  /** Runs before the picture is made, such as fetching its photos. Keep it stable, and never let it reject. */
  prepare?: (data: T) => Promise<T>;
  text: string;
  filename?: string;
  /** Adds "Copy link", for when the picture is saved and has no link to tap. */
  link?: string;
  onClose: () => void;
}

/**
 * A scaled preview of a 1080×1920 card, which is made into a PNG while it is looked at. Share hands that over in the
 * same tap, which is the only way iOS opens its share sheet, or saves it. Mount it inside AnimatePresence.
 */
export function PictureShareSheet<T>({ title, data, Card, prepare, text, filename, link, onClose }: Props<T>) {
  const exportRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ShareStatus | null>(null);
  const [scale, setScale] = useState(320 / SHARE_CARD_WIDTH);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preparing, setPreparing] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [prepared, setPrepared] = useState<T | null>(null);
  const ready = prepare ? prepared : data;

  useEffect(() => {
    const node = previewRef.current;
    if (!node) return;
    const update = () => setScale(node.clientWidth / SHARE_CARD_WIDTH);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!prepare) return;
    let cancelled = false;
    void prepare(data).then((next) => {
      if (!cancelled) setPrepared(next);
    });
    return () => {
      cancelled = true;
    };
  }, [data, prepare]);

  useEffect(() => {
    setBlob(null);
    setPreparing(true);
    if (!ready) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      const node = exportRef.current?.querySelector("[data-share-card]");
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
  }, [ready, attempt]);

  function share() {
    if (preparing) return;
    setStatus(null);
    if (!blob) return setAttempt(attempt + 1); // the picture could not be made: try again
    setBusy(true);
    // Keep navigator.share on this tap: the PNG is already cached.
    void shareOrDownloadBlob(blob, { text, filename }).then((result) => {
      setBusy(false);
      if (result === "cancelled" || result === "shared") {
        setStatus(null);
        if (result === "shared") onClose();
        return;
      }
      setStatus(result);
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link!);
      setStatus("link");
    } catch {
      setStatus("no-link");
    }
  }

  const shareDisabled = preparing || busy || (!blob && !status);

  return (
    <>
      {ready && (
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
          <Card data={ready} />
        </div>
      )}
      <ShareDialog title={title} onClose={onClose}>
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
              <Card data={ready ?? data} />
            </div>
          </div>
        </div>
        {/* The answer to the tap has its own line above the button, so it is always in view and moves nothing. */}
        <div className="share-today-foot">
          <p className="share-today-status" role="status">{statusCopy(status)}</p>
          <div className="share-today-actions">
            <Button className="min-w-0 flex-1" disabled={shareDisabled} onClick={share}>
              {preparing ? <span className="share-today-spinner" aria-hidden /> : <Share size={18} aria-hidden />}
              {preparing ? "Preparing…" : "Share"}
            </Button>
            {link && <Button variant="outline" className="!w-auto shrink-0" onClick={() => void copyLink()}>Copy link</Button>}
          </div>
        </div>
      </ShareDialog>
    </>
  );
}

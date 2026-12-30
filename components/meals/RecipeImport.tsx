"use client";

import { Camera, ChevronLeft, ClipboardPaste, Link2, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { MAX_CUSTOM_RECIPES, type RecipeDraft, type RecipeSource } from "@/lib/logic/customRecipes";
import { fetchImportStatus, ImportError, importLink, importPage, importPhotos, importVideo, minutesText, type ImportStatus, type SharedRecipe } from "@/lib/recipeImport";
import { isVideoSite, linkInText, readPageLink, readRecipeLink } from "@/lib/recipeLink";
import { isRecipePhotoPublicEnabled, isRecipeVideoPublicEnabled } from "@/lib/recipePhoto";

const field = "min-h-11 w-full rounded-control border border-line bg-surface px-3 text-[16px] text-ink";
const MAX_PHOTOS = 4;

/** What the server says this person may import. `status` stays null while it is unknown, and then nothing is offered. */
export function useImportStatus(): { status: ImportStatus | null; checked: boolean; refresh: () => void } {
  const [status, setStatus] = useState<ImportStatus | null>(null);
  const [checked, setChecked] = useState(false);
  const live = useRef(true);
  const refresh = useCallback(() => {
    void fetchImportStatus().then((next) => {
      if (!live.current) return;
      // The public switches can only hide an option. They never turn one on.
      setStatus(next && {
        link: { enabled: !!next.link?.enabled },
        photo: { ...next.photo, enabled: next.photo.enabled && isRecipePhotoPublicEnabled() },
        video: { ...next.video, enabled: next.video.enabled && isRecipeVideoPublicEnabled() },
      });
      setChecked(true);
    });
  }, []);
  useEffect(() => {
    live.current = true;
    refresh();
    return () => { live.current = false; };
  }, [refresh]);
  return { status, checked, refresh };
}

type Step = "choose" | "video" | "link";
type Work = { kind: "photo" | "video" | "link" | "website"; uploaded: number | null };

export const canImportRecipes = (status: ImportStatus | null) => !!status && (status.link.enabled || status.photo.enabled || status.video.enabled);

/** Worth another try as it is, without changing anything. */
const RETRY = new Set(["try_again", "offline", "slow_down", "page_failed", "upload_failed"]);

const spent = (kind: "photo" | "video", limit: number) => `You've used today's ${limit} ${kind} import${limit === 1 ? "" : "s"}. They reset at midnight.`;
const left = (kind: "photo" | "video", s: { remainingToday: number; dailyLimit: number }) =>
  s.remainingToday > 0 ? `${s.remainingToday} of ${s.dailyLimit} ${kind} import${s.dailyLimit === 1 ? "" : "s"} left today` : spent(kind, s.dailyLimit);

/** The three ways in, the progress view, and what went wrong. Used in the My Recipes sheet and on /meals/import. */
export function RecipeImportPanel({
  status, savedCount, shared, justSaved = false, onDraft, onChecked, onDone,
}: {
  status: ImportStatus;
  savedCount: number;
  /** From the phone's share menu. */
  shared?: SharedRecipe | null;
  /** A recipe was saved a moment ago, so this is "Import another". */
  justSaved?: boolean;
  onDraft: (recipe: RecipeDraft, source: RecipeSource) => void;
  /** After every try, because it may have used an import. */
  onChecked: () => void;
  onDone?: () => void;
}) {
  const videoOn = status.video.enabled;
  const sharedVideo = videoOn ? shared?.files.find((f) => f.type.startsWith("video/")) ?? null : null;
  const sharedPhotos = shared?.files.filter((f) => f.type.startsWith("image/")) ?? [];
  const [step, setStep] = useState<Step>(sharedVideo ? "video" : shared?.link && !sharedPhotos.length ? "link" : justSaved && status.link.enabled ? "link" : "choose");
  const [link, setLink] = useState(shared?.link ?? "");
  const [caption, setCaption] = useState(shared?.caption ?? "");
  const [video, setVideo] = useState<File | null>(sharedVideo);
  const [photos, setPhotos] = useState<File[]>(sharedPhotos.slice(0, MAX_PHOTOS));
  const [work, setWork] = useState<Work | null>(null);
  const [problem, setProblem] = useState<{ code: string; message: string } | null>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);
  const last = useRef<(() => void) | null>(null);
  /** The link came from the clipboard, so ask before using it. */
  const [offered, setOffered] = useState(false);
  useEffect(() => () => running.current?.abort(), []);

  const full = savedCount >= MAX_CUSTOM_RECIPES;
  const videoLeft = status.video.remainingToday > 0;
  const photoLeft = status.photo.remainingToday > 0;
  const isVideo = !!readRecipeLink(link.trim()) || isVideoSite(link.trim());
  const linkReady = !!link.trim() && !full && (isVideo ? videoOn && videoLeft : status.link.enabled);

  async function run(kind: Work["kind"], read: (signal: AbortSignal) => Promise<unknown>) {
    last.current = () => void run(kind, read);
    const controller = new AbortController();
    running.current = controller;
    setProblem(null);
    setWork({ kind, uploaded: kind === "video" ? 0 : null });
    try {
      const recipe = (await read(controller.signal)) as RecipeDraft;
      if (!controller.signal.aborted) onDraft(recipe, kind);
    } catch (error) {
      if (controller.signal.aborted) return;
      setProblem(error instanceof ImportError
        ? { code: error.code, message: error.message }
        : { code: "try_again", message: "Something went wrong. Check your connection and try again." });
    } finally {
      if (running.current === controller) {
        running.current = null;
        setWork(null);
        onChecked();
      }
    }
  }

  const started = useRef(false);
  useEffect(() => {
    // They already said yes to this link. A video asks once more, because it uses up one of the day's imports.
    if (!shared?.start || started.current || isVideo || !linkReady) return;
    started.current = true;
    void run("website", (signal) => importPage(link.trim(), signal));
  });

  function cancel() {
    running.current?.abort();
    running.current = null;
    setWork(null);
    onChecked();
  }

  const readPhotos = (files: File[]) => {
    if (files.length) void run("photo", (signal) => importPhotos(files.slice(0, MAX_PHOTOS), signal));
  };
  const readVideo = (file: File) => run("video", (signal) =>
    importVideo(file, caption, status.video, (uploaded) => setWork((cur) => cur && { ...cur, uploaded }), signal));

  /** Phones only let an app read the clipboard right after a tap, and may ask first. */
  async function pasteLink() {
    try {
      const copied = linkInText(await navigator.clipboard.readText());
      const usable = !!copied && !!(readRecipeLink(copied) || readPageLink(copied));
      if (usable) setLink(copied);
      else linkField.current?.focus();
      setOffered(usable);
    } catch {
      linkField.current?.focus(); // no permission: they can paste by hand
    }
  }

  if (work) return <Working work={work} onCancel={cancel} />;

  const back = (
    <button type="button" onClick={() => { setStep("choose"); setProblem(null); }} className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-full pr-3 text-sm font-semibold text-link">
      <ChevronLeft size={18} aria-hidden />
      All options
    </button>
  );
  const captionField = (
    <label className="block text-sm font-medium">Paste the caption (optional)
      <textarea
        value={caption}
        maxLength={8000}
        onChange={(e) => setCaption(e.target.value)}
        placeholder="Captions often list the exact amounts"
        className="mt-1 min-h-[88px] w-full rounded-[18px] border border-line bg-surface px-3 py-3 text-[16px]"
      />
    </label>
  );

  return (
    <div className="space-y-3">
      {videoOn && problem && problem.message === "We couldn't read this TikTok. Paste the caption or save the video and upload it." ? (
        <p role="status" className="text-sm text-muted">{problem.message}</p>
      ) : problem && (
        <div role="alert" className="space-y-2 rounded-[18px] border border-streak bg-streak-tint px-4 py-3 text-sm text-ink">
          <p>{problem.message}</p>
          {RETRY.has(problem.code) && last.current && <Button size="md" variant="neutral" onClick={() => last.current?.()}>Try again</Button>}
          {problem.code === "needs_upload" && step === "link" && videoOn && (
            <Button size="md" variant="neutral" onClick={() => { setStep("video"); setProblem(null); }}>Upload the video</Button>
          )}
        </div>
      )}
      {justSaved && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-[18px] bg-pale px-4 py-3 text-link">
          <div>
            <p className="font-semibold">{full ? "Saved!" : "Saved! Import another"}</p>
            <p className="text-sm tabular-nums">{savedCount} of your favorites added</p>
          </div>
          {onDone && <Button size="md" variant="neutral" onClick={onDone}>Done</Button>}
        </div>
      )}
      {full && (
        <p className="rounded-[18px] bg-pale px-4 py-3 text-sm text-link">
          You have {MAX_CUSTOM_RECIPES} saved recipes, which is the limit. Delete one in My Recipes to add another.
        </p>
      )}

      {(step === "choose" || (step === "video" && !videoOn)) && (
        <div className="space-y-2">
          {photos.length > 0 && status.photo.enabled && (
            <Button disabled={full || !photoLeft} onClick={() => readPhotos(photos)}>
              Read the {photos.length === 1 ? "photo" : `${photos.length} photos`} you shared
            </Button>
          )}
          {(status.link.enabled || status.video.enabled) && (
            <Choice
              icon={<Link2 size={20} />}
              title="Paste a link"
              detail={!videoOn ? "Any recipe website" : status.link.enabled ? "Recipe site, YouTube, TikTok, Instagram" : "YouTube, TikTok, or Instagram"}
              disabled={full || (!status.link.enabled && !videoLeft)}
              onClick={() => { setStep("link"); if (!link) void pasteLink(); }}
            />
          )}
          {videoOn && (
              <Choice icon={<Video size={20} />} title="Upload video" detail={`MP4, MOV, or WebM, up to ${minutesText(status.video.maxSeconds)}`} disabled={full || !videoLeft} onClick={() => setStep("video")} />
          )}
          {status.photo.enabled && (
            <Choice icon={<Camera size={20} />} title="Take or upload photo" detail="Up to 4 photos of one recipe" disabled={full || !photoLeft}>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={full || !photoLeft}
                aria-label="Take or upload photo"
                className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  e.target.value = "";
                  setPhotos([]);
                  readPhotos(files);
                }}
              />
            </Choice>
          )}
          <div className="space-y-0.5 pt-1 text-[13px] leading-5 text-muted">
            {videoOn && <p>{left("video", status.video)}</p>}
            {status.photo.enabled && <p>{left("photo", status.photo)}</p>}
          </div>
        </div>
      )}

      {step === "video" && videoOn && (
        <div className="space-y-3">
          {back}
          <Choice icon={<Video size={20} />} title={video ? "Choose another video" : "Choose a video"} detail={video ? `Ready: ${video.name === "shared" ? "the video you shared" : video.name}` : `Up to ${minutesText(status.video.maxSeconds)} and ${status.video.maxMb} MB`}>
            <input
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm"
              aria-label="Choose a video"
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              onChange={(e) => {
                setVideo(e.target.files?.[0] ?? null);
                setProblem(null);
                e.target.value = "";
              }}
            />
          </Choice>
          {captionField}
          <Button data-keyboard-action="" disabled={!video || full || !videoLeft} onClick={() => video && void readVideo(video)}>Get the recipe</Button>
          <p className="text-[13px] text-muted">{left("video", status.video)}</p>
        </div>
      )}

      {step === "link" && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const url = link.trim();
            if (!linkReady) return;
            if (isVideo && videoOn) void run("link", (signal) => importLink(url, caption, signal));
            else if (!isVideo) void run("website", (signal) => importPage(url, signal));
          }}
        >
          {back}
          <label className="block text-sm font-medium">Link to the recipe
            <input ref={linkField} className={`${field} mt-1`} type="url" inputMode="url" autoComplete="off" autoCapitalize="none" maxLength={1000} placeholder="https://" value={link} onChange={(e) => { setLink(e.target.value); setOffered(false); }} />
          </label>
          <Button size="md" variant="neutral" onClick={() => void pasteLink()}>
            <ClipboardPaste size={16} aria-hidden />
            Paste link
          </Button>
          {offered && link && <p role="status" className="card-title">Import this recipe?</p>}
          {isVideo && videoOn && captionField}
          {isVideo && !videoOn && <p className="text-sm text-muted">Paste a link from a recipe site or food blog.</p>}
          {!!link.trim() && !isVideo && !status.link.enabled && <p className="text-sm text-muted">{videoOn ? "Website links are off right now. A YouTube, TikTok, or Instagram link still works." : "Website links are off right now. You can still paste or type a recipe."}</p>}
          <Button type="submit" data-keyboard-action="" disabled={!linkReady}>{offered ? "Import this recipe" : "Get the recipe"}</Button>
          <p className="text-[13px] text-muted">{isVideo && videoOn ? left("video", status.video) : "Works with most recipe sites and food blogs."}</p>
        </form>
      )}

      <div className="space-y-1.5 border-t border-line pt-3 text-[13px] leading-5 text-muted">
        <p>{videoOn ? "Only import recipes you're allowed to use. We save the recipe, not the video." : "Only import recipes you're allowed to use."}</p>
        <p>
          {videoOn
            ? "We send your photos and any caption you add to them to Anthropic (Claude). Only Google (Gemini) receives your videos, including their sound, your YouTube links, TikTok captions, and any caption you add to a video. For TikTok, our server asks TikTok for the public caption."
            : "We send your photos and any caption you add to them to Anthropic (Claude)."}
          {" "}
          For a website, our server opens the page, and sends its text to Anthropic (Claude) only when the page has no recipe details we can read.
          If Anthropic is not set up, or Gemini is selected instead, photos, captions added to them, and website text go to Google (Gemini).
          {" "}
          {videoOn
            ? "We do not store your photos. Uploaded videos are deleted from our storage right after they are read, or normally within 24 hours if that is interrupted."
            : "We do not store your photos."}
          {" "}
          We currently use Google&apos;s unpaid Gemini API service, so Google may use the content we send to improve its products, and human reviewers may read it.
        </p>
        <a href="/privacy" target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2">Privacy Policy</a>
      </div>
    </div>
  );
}

function Choice({ icon, title, detail, disabled, onClick, children }: {
  icon: ReactNode; title: string; detail: string; disabled?: boolean; onClick?: () => void; children?: ReactNode;
}) {
  const look = `glass relative flex min-h-[64px] w-full items-center gap-3 rounded-[22px] px-4 py-3 text-left transition-transform duration-150 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-accent ${disabled ? "opacity-50" : "active:scale-[0.99]"}`;
  const inside = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-pale text-link" aria-hidden>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-ink">{title}</span>
        <span className="block truncate text-[13px] text-muted">{detail}</span>
      </span>
      {children}
    </>
  );
  // With a file field on top, the field is the control. A button around it would be two in one.
  return children ? <div className={look}>{inside}</div> : <button type="button" disabled={disabled} onClick={onClick} className={look}>{inside}</button>;
}

/** Shown in turn while the server works. The answer arrives in one piece, so these follow the clock, not real progress. */
const STAGES: Record<Work["kind"], [number, string][]> = {
  photo: [[0, "Reading the recipe…"], [6, "Building your recipe…"]],
  website: [[0, "Reading the recipe…"], [5, "Building your recipe…"]],
  video: [[0, "Watching the video…"], [8, "Listening for amounts…"], [22, "Building your recipe…"]],
  link: [[0, "Watching the video…"], [8, "Listening for amounts…"], [22, "Building your recipe…"]],
};

function Working({ work, onCancel }: { work: Work; onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  const uploading = work.uploaded !== null && work.uploaded < 1;
  useEffect(() => {
    if (uploading) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [uploading]);
  const stage = STAGES[work.kind].findLast(([from]) => seconds >= from)?.[1];
  const percent = Math.round((work.uploaded ?? 0) * 100);
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center gap-5 px-2 text-center">
      <span className="glass grid size-20 place-items-center rounded-full text-link" aria-hidden>
        <span className="size-9 animate-spin rounded-full border-[3px] border-line border-t-accent" />
      </span>
      <div className="space-y-1">
        <p role="status" className="card-title">{uploading ? "Uploading your video…" : stage}</p>
        <p className="text-sm tabular-nums text-muted">
          {uploading ? `${percent}% uploaded. Keep this screen open.` : work.kind === "photo" || work.kind === "website" ? "This usually takes a few seconds." : "This can take up to a minute and a half."}
        </p>
      </div>
      <div className={`h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-line ${uploading ? "" : "invisible"}`} aria-hidden>
        <div className="h-full origin-left rounded-full bg-accent transition-transform duration-150" style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
      <Button size="md" variant="neutral" onClick={onCancel}>Cancel</Button>
    </div>
  );
}

"use client";

import { Camera, ChevronLeft, ClipboardPaste, Link2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { MAX_CUSTOM_RECIPES, type RecipeDraft, type RecipeSource } from "@/lib/logic/customRecipes";
import { fetchImportStatus, ImportError, importPage, importPhotos, type ImportStatus, type SharedRecipe } from "@/lib/recipeImport";
import { isVideoSite, linkInText, readPageLink, readRecipeLink } from "@/lib/recipeLink";
import { useApp } from "@/lib/store";

const field = "min-h-11 w-full rounded-control border border-line bg-surface px-3 text-base text-ink placeholder:text-muted";
const MAX_PHOTOS = 4;

/** The last answer, and whose it was. Kept only while the app stays open, and never shown to anybody else. */
export type KnownStatus = { who: string | null; status: ImportStatus | null };
let known: KnownStatus | null = null;

/** The answer to show before the server has replied again: the last one, if it was this person's. `undefined` when there is none. */
export function rememberedStatus(last: KnownStatus | null, who: string | null): ImportStatus | null | undefined {
  return last && last.who === who ? last.status : undefined;
}

/**
 * What the server says this person may import. `status` stays null while it is unknown, and then nothing is offered.
 * The server is asked every time. Until it answers, the last answer of this visit is shown, so coming back to
 * My Recipes does not flash a placeholder. The server still decides each import when it is tried.
 */
export function useImportStatus(): { status: ImportStatus | null; checked: boolean; refresh: () => void } {
  const who = useApp().accountUser ?? null;
  const remembered = rememberedStatus(known, who);
  const [status, setStatus] = useState<ImportStatus | null>(remembered ?? null);
  const [checked, setChecked] = useState(remembered !== undefined);
  const live = useRef(true);
  const refresh = useCallback(() => {
    void fetchImportStatus().then((next) => {
      known = { who, status: next };
      if (!live.current) return;
      setStatus(next);
      setChecked(true);
    });
  }, [who]);
  useEffect(() => {
    live.current = true;
    refresh();
    return () => { live.current = false; };
  }, [refresh]);
  return { status, checked, refresh };
}

type Step = "choose" | "link";
type Work = "photo" | "website";

export const canImportRecipes = (status: ImportStatus | null) => !!status && (status.link.enabled || status.photo.enabled);

/** A link is the only way in, so there is nothing to choose between. */
export const onlyLinks = (status: ImportStatus) => status.link.enabled && !status.photo.enabled;

/** Where the panel opens: on what was shared, straight on the link field when that is the only way in, or on the choices. */
export function firstStep(status: ImportStatus, at: { sharedLink: boolean; sharedPhotos: boolean; justSaved: boolean }): Step {
  if (at.sharedLink && !at.sharedPhotos) return "link";
  if (at.justSaved && status.link.enabled) return "link";
  return onlyLinks(status) ? "link" : "choose";
}

/**
 * What is wrong with an address before anything is sent, or null. The server's own words for the same thing
 * (app/api/recipes/link), so it is said the same way whoever notices first.
 */
export const linkProblem = (link: string) => (readPageLink(link) ? null : { code: "bad_link", message: "Paste the full address of a recipe page." });

/** Worth another try as it is, without changing anything. */
const RETRY = new Set(["try_again", "offline", "slow_down", "page_failed"]);

const photosLeft = ({ remainingToday: left, dailyLimit: limit }: ImportStatus["photo"]) => {
  const imports = `${limit} photo import${limit === 1 ? "" : "s"}`;
  return left > 0 ? `${left} of ${imports} left today` : `You've used today's ${imports}. They reset at midnight.`;
};

/** The ways in, the progress view, and what went wrong. Used in the My Recipes sheet and on /meals/import. */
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
  const sharedPhotos = shared?.files.filter((f) => f.type.startsWith("image/")) ?? [];
  const linkOnly = onlyLinks(status);
  const [step, setStep] = useState<Step>(() => firstStep(status, { sharedLink: !!shared?.link, sharedPhotos: sharedPhotos.length > 0, justSaved }));
  const [link, setLink] = useState(shared?.link ?? "");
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
  const photoLeft = status.photo.remainingToday > 0;
  /** A link to a video site is never sent. The field says what to paste instead. */
  const isVideo = isVideoSite(link.trim());
  /** An address that cannot be used is said under its field, tied to it. Every other problem has the box at the top. */
  const wrongLink = step === "link" && problem?.code === "bad_link" ? problem.message : null;
  const linkReady = !!link.trim() && !full && !isVideo && status.link.enabled;

  async function run(kind: Work, read: (signal: AbortSignal) => Promise<unknown>) {
    last.current = () => void run(kind, read);
    const controller = new AbortController();
    running.current = controller;
    setProblem(null);
    setWork(kind);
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
    // They already said yes to this link.
    if (!shared?.start || started.current || !linkReady) return;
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

  /** Phones only let an app read the clipboard right after a tap, and may ask first. */
  async function pasteLink() {
    try {
      const copied = linkInText(await navigator.clipboard.readText());
      const usable = !!copied && !!(readRecipeLink(copied) || readPageLink(copied));
      if (usable) { setLink(copied); setProblem(null); }
      else linkField.current?.focus();
      setOffered(usable);
    } catch {
      linkField.current?.focus(); // no permission: they can paste by hand
    }
  }

  if (work) return <Working work={work} onCancel={cancel} />;

  const back = linkOnly ? null : (
    <button type="button" onClick={() => { setStep("choose"); setProblem(null); }} className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-full pr-3 text-sm font-semibold text-link">
      <ChevronLeft size={18} aria-hidden />
      All options
    </button>
  );
  return (
    <div className="space-y-3">
      {shared?.files.some((f) => f.type.startsWith("video/")) && (
        <p role="status" className="rounded-inner bg-pale px-4 py-3 text-sm text-link">We can&apos;t read videos. Choose another way below.</p>
      )}
      {problem && !wrongLink && (
        <div role="alert" className="space-y-2 rounded-inner border border-streak bg-streak-tint px-4 py-3 text-sm text-ink">
          <p>{problem.message}</p>
          {RETRY.has(problem.code) && last.current && <Button size="md" variant="neutral" onClick={() => last.current?.()}>Try again</Button>}
        </div>
      )}
      {justSaved && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-inner bg-pale px-4 py-3 text-link">
          <div>
            <p className="font-semibold">{full ? "Saved!" : "Saved! Import another"}</p>
            <p className="text-sm tabular-nums">{savedCount} of your favorites added</p>
          </div>
          {onDone && <Button size="md" variant="neutral" onClick={onDone}>Done</Button>}
        </div>
      )}
      {full && (
        <p className="rounded-inner bg-pale px-4 py-3 text-sm text-link">
          You have {MAX_CUSTOM_RECIPES} saved recipes, which is the limit. Delete one in My Recipes to add another.
        </p>
      )}

      {step === "choose" && (
        <div className="space-y-2">
          {photos.length > 0 && status.photo.enabled && (
            <Button disabled={full || !photoLeft} onClick={() => readPhotos(photos)}>
              Read the {photos.length === 1 ? "photo" : `${photos.length} photos`} you shared
            </Button>
          )}
          {status.link.enabled && (
            <Choice
              icon={<Link2 size={20} />}
              title="Paste a link"
              detail="Any recipe website"
              disabled={full}
              onClick={() => { setStep("link"); if (!link) void pasteLink(); }}
            />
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
          <div className="pt-1 text-caption text-muted">
            {status.photo.enabled && <p>{photosLeft(status.photo)}</p>}
          </div>
        </div>
      )}

      {step === "link" && (
        <form
          className="space-y-3"
          // The browser's own bubble would cover the field's buttons. What is wrong is said under the field instead.
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const url = link.trim();
            if (!linkReady) return;
            const wrong = linkProblem(url);
            if (wrong) {
              setProblem(wrong);
              linkField.current?.focus();
            } else void run("website", (signal) => importPage(url, signal));
          }}
        >
          {back}
          <div>
          <label className="block text-sm font-medium">Link to the recipe
            <input ref={linkField} className={`${field} mt-1 ${wrongLink ? "!border-streak" : ""}`} type="url" aria-invalid={wrongLink ? true : undefined} aria-describedby={wrongLink ? "recipe-link-problem" : undefined} inputMode="url" autoComplete="off" autoCapitalize="none" maxLength={1000} placeholder="https://" value={link} onChange={(e) => { setLink(e.target.value); setOffered(false); if (wrongLink) setProblem(null); }} />
          </label>
          {wrongLink && <p id="recipe-link-problem" role="alert" className="mt-1.5 text-sm text-streak-dark">{wrongLink}</p>}
          </div>
          <Button size="md" variant="neutral" onClick={() => void pasteLink()}>
            <ClipboardPaste size={16} aria-hidden />
            Paste link
          </Button>
          {offered && link && <p role="status" className="card-title">Import this recipe?</p>}
          {isVideo && <p className="text-sm text-muted">Paste a link from a recipe site or food blog.</p>}
          {!!link.trim() && !isVideo && !status.link.enabled && <p className="text-sm text-muted">Website links are off right now. You can still paste or type a recipe.</p>}
          <Button type="submit" data-keyboard-action="" disabled={!linkReady}>{offered ? "Import this recipe" : "Get the recipe"}</Button>
          <p className="text-caption text-muted">Works with most recipe sites and food blogs.</p>
        </form>
      )}

      <div className="space-y-1.5 border-t border-line pt-3 text-caption text-muted">
        <p>{"Only import recipes you're allowed to use."}</p>
        <p>
          We send your photos and any caption you add to them to Anthropic (Claude).
          {" "}
          For a website, our server opens the page, and sends its text to Anthropic (Claude) only when the page has no recipe details we can read.
          {" "}
          We do not store your photos.
        </p>
        <a href="/privacy" target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2">Privacy Policy</a>
      </div>
    </div>
  );
}

function Choice({ icon, title, detail, disabled, onClick, children }: {
  icon: ReactNode; title: string; detail: string; disabled?: boolean; onClick?: () => void; children?: ReactNode;
}) {
  const look = `glass relative flex min-h-[64px] w-full items-center gap-3 rounded-inner px-4 py-3 text-left transition-transform duration-press focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-accent ${disabled ? "opacity-50" : "active:scale-[0.978]"}`;
  const inside = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-pale text-link" aria-hidden>{icon}</span>
      <span className="min-w-0">
        <span className="block text-body-sm font-semibold text-ink">{title}</span>
        <span className="block truncate text-caption text-muted">{detail}</span>
      </span>
      {children}
    </>
  );
  // With a file field on top, the field is the control. A button around it would be two in one.
  return children ? <div className={look}>{inside}</div> : <button type="button" disabled={disabled} onClick={onClick} className={look}>{inside}</button>;
}

/** Shown in turn while the server works. The answer arrives in one piece, so these follow the clock, not real progress. */
const STAGES: Record<Work, [number, string][]> = {
  photo: [[0, "Reading the recipe…"], [6, "Building your recipe…"]],
  website: [[0, "Reading the recipe…"], [5, "Building your recipe…"]],
};

function Working({ work, onCancel }: { work: Work; onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const stage = STAGES[work].findLast(([from]) => seconds >= from)?.[1];
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center gap-5 px-2 text-center">
      <span className="glass grid size-20 place-items-center rounded-full text-link" aria-hidden>
        <span className="size-9 animate-spin rounded-full border-[3px] border-line border-t-accent" />
      </span>
      <div className="space-y-1">
        <p role="status" className="card-title">{stage}</p>
        <p className="text-sm text-muted">This usually takes a few seconds.</p>
      </div>
      <Button size="md" variant="neutral" onClick={onCancel}>Cancel</Button>
    </div>
  );
}

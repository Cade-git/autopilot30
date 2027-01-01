"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { keepEditing } from "@/components/meals/heldReview";
import { ImportConsentPrompt } from "@/components/meals/ImportConsentPrompt";
import { canImportRecipes, RecipeImportPanel, useImportStatus } from "@/components/meals/RecipeImport";
import { RecipeReview, type UnsavedReview } from "@/components/meals/RecipeImportReview";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { ESTIMATED_MACROS_NOTE, type RecipeDraft, type RecipeSource } from "@/lib/logic/customRecipes";
import { recipeLinkIn, takeOfferedLink, takeSharedRecipe, type SharedRecipe } from "@/lib/recipeImport";
import { useApp } from "@/lib/store";
import { dayName, useAddToWeek } from "@/components/meals/useAddToWeek";
import Link from "next/link";

export default function ImportPage() {
  return <AppScreen>{(state) => <Import state={state} />}</AppScreen>;
}

/** Opened by the phone's share menu, already filled in, or by hand. */
function Import({ state }: { state: ReadyState }) {
  const app = useApp();
  const router = useRouter();
  const toast = useToast();
  const { status, checked, refresh } = useImportStatus();
  const [shared, setShared] = useState<SharedRecipe | null | "loading">("loading");
  const [found, setFound] = useState<{ recipe: RecipeDraft; source: RecipeSource; kept?: UnsavedReview } | null>(null);
  const [consentDismissed, setConsentDismissed] = useState(false);
  const taken = useRef(false);
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  useEffect(() => {
    if (taken.current) return; // the shared file is deleted when it is read, so read it once
    taken.current = true;
    const query = new URLSearchParams(window.location.search);
    const how = query.get("shared");
    const link = takeOfferedLink();
    const sent = recipeLinkIn(query.get("url") ?? "");
    // The link is in the field now, so it doesn't stay in the address or the history.
    if (sent) window.history.replaceState(window.history.state, "", "/meals/import");
    if (sent && !link) return setShared({ files: [], link: sent });
    if (link) return setShared({ files: [], link, start: true });
    void (how === "1" ? takeSharedRecipe() : Promise.resolve(null)).then((next) => {
      setShared(next);
      if (how === "missed") toast("That didn't come through. Choose it here instead.");
    });
  }, [toast]);

  const ready = checked && shared !== "loading";
  const open = canImportRecipes(status);
  const needsConsent = !!app.accountUser && app.currentConsent === false;
  const consentPrompt = needsConsent && !consentDismissed;
  const addToWeekNow = useAddToWeek();
  const [saves, setSaves] = useState(0);
  return (
    <>
      <Link href="/meals?tab=recipes" className="-mb-3 -ml-1 inline-flex min-h-11 items-center gap-1 rounded-full pr-3 text-sm font-semibold text-link">
        <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
        My Recipes
      </Link>
      <h1 className="screen-title">Import recipe</h1>
      <Card className="min-h-[340px] lg:max-w-xl">
        {!ready ? (
          <div role="status" aria-label="Loading" className="animate-pulse space-y-2">
            {[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-inner bg-line" />)}
          </div>
        ) : needsConsent ? (
          <p className="text-sm text-muted">You can still paste or type a recipe in My Recipes.</p>
        ) : open ? (
          <RecipeImportPanel
            key={saves}
            status={status!}
            savedCount={state.customRecipes?.length ?? 0}
            shared={saves ? null : shared}
            justSaved={saves > 0}
            onDone={() => router.push("/meals?tab=recipes")}
            onChecked={refresh}
            onDraft={(recipe, source) => setFound({ recipe, source })}
          />
        ) : (
          <p className="text-sm text-muted">Recipe import isn&apos;t available right now. You can still paste or type a recipe in My Recipes.</p>
        )}
      </Card>
      {consentPrompt && (
        <ImportConsentPrompt
          onNotNow={() => {
            setConsentDismissed(true);
            router.push("/meals?tab=recipes");
          }}
          onAgreed={() => setConsentDismissed(true)}
        />
      )}
      {found && (
        <RecipeReview
          state={state}
          draft={found.recipe}
          source={found.source}
          note={ESTIMATED_MACROS_NOTE}
          kept={found.kept}
          onClose={(unsaved) => {
            setFound(null);
            if (!unsaved) return;
            toast("Recipe not saved.", {
              actionLabel: "Keep editing",
              // The message outlives this page. Once the page is gone, the review opens in My Recipes.
              onAction: () => (here.current
                ? setFound({ ...found, kept: unsaved })
                : keepEditing({ draft: found.recipe, source: found.source, note: ESTIMATED_MACROS_NOTE, kept: unsaved }, router)),
            });
          }}
          onSave={async (recipe, addToWeek) => {
            const planned = await app.saveCustomRecipe(recipe, { plan: !addToWeek });
            if (addToWeek) addToWeekNow(recipe.id);
            else if (planned) toast(`Saved, and on your plan for ${dayName(planned, app.today)}. Your grocery list is updated.`);
            setFound(null);
            setSaves((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

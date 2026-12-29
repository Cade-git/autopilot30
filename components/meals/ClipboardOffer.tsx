"use client";

import { Link2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { offerRecipeLink, recipeLinkIn } from "@/lib/recipeImport";

const HIDDEN_KEY = "autopilot30:hide_link_offer";

/**
 * "Add recipe from link?" when the app opens. The clipboard is only read after a tap, because that is when phones ask.
 * Where the person already allowed it for good, the offer shows only when there is a recipe link to add.
 */
export function ClipboardOffer({ dismissible = true }: { dismissible?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!navigator.clipboard?.readText) return;
    try {
      if (dismissible && window.localStorage.getItem(HIDDEN_KEY)) return;
    } catch {
      // Storage blocked: offer it anyway.
    }
    let gone = false;
    const look = async () => {
      const allowed = await navigator.permissions?.query({ name: "clipboard-read" as PermissionName }).then((p) => p.state === "granted", () => false);
      if (!allowed) return !gone && setShow(true);
      const link = await navigator.clipboard.readText().then(recipeLinkIn, () => null);
      if (!gone) setShow(!!link);
    };
    void look();
    window.addEventListener("focus", look);
    return () => {
      gone = true;
      window.removeEventListener("focus", look);
    };
  }, [dismissible]);

  if (!show) return null;

  async function add() {
    const link = await navigator.clipboard.readText().then(recipeLinkIn, () => null);
    if (link) offerRecipeLink(link);
    else toast("There's no recipe link copied yet. Paste one here.");
    router.push("/meals/import");
  }

  return (
    <div className="flex items-center gap-1 rounded-[22px] border border-line pl-4 pr-1">
      <button type="button" onClick={() => void add()} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 text-left">
        <Link2 size={20} className="shrink-0 text-link" aria-hidden />
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold">Add recipe from link?</span>
          <span className="block text-[13px] text-muted">Copy a link anywhere, then tap here</span>
        </span>
      </button>
      {dismissible && (
        <button
          type="button"
          aria-label="Hide this"
          onClick={() => {
            setShow(false);
            try {
              window.localStorage.setItem(HIDDEN_KEY, "1");
            } catch {
              // It is back the next time.
            }
          }}
          className="grid size-11 shrink-0 place-items-center text-muted"
        >
          <X size={18} aria-hidden />
        </button>
      )}
    </div>
  );
}

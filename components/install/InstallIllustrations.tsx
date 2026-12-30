import { Bookmark, ChevronRight, Compass, Copy, Ellipsis, Share, SquarePlus } from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { APP_NAME, SITE_URL } from "@/lib/config";

const HOST = new URL(SITE_URL).host;

/** Drawn, simplified and silent: the words beside them carry the meaning. */
export function StepPicture({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="a2hs-picture" aria-hidden="true">
      {step === 1 && (
        <div className="a2hs-share">
          <div><span className="a2hs-tile"><Share size={24} /></span><b>Share</b><small>If it’s visible</small></div>
          <i>or</i>
          <div><span className="a2hs-pair"><span className="a2hs-tile"><Ellipsis size={24} /></span><ChevronRight size={16} /><span className="a2hs-tile"><Share size={24} /></span></span><b>••• then Share</b><small>If it’s in the menu</small></div>
        </div>
      )}
      {step === 2 && (
        <div className="a2hs-menu">
          <p><Copy size={18} />Copy</p>
          <p data-on=""><SquarePlus size={18} />Add to Home Screen</p>
          <p><Bookmark size={18} />Bookmarks</p>
        </div>
      )}
      {step === 3 && (
        <div className="a2hs-menu">
          <p className="a2hs-bar"><span>Cancel</span><span className="a2hs-add">Add</span></p>
          <p className="a2hs-app"><BrandMark className="size-11 rounded-[10px]" /><span><b>{APP_NAME}</b><small>{HOST}</small></span></p>
          <p className="a2hs-bar a2hs-web"><span>Open as Web App</span><span className="a2hs-switch" /></p>
        </div>
      )}
    </div>
  );
}

export function BrowserMenuPicture({ label }: { label: string }) {
  return (
    <div className="a2hs-picture" aria-hidden="true">
      <div className="a2hs-menu">
        <p className="a2hs-bar"><small>{HOST}</small><span className="a2hs-dots"><Ellipsis size={18} /></span></p>
        <p data-on=""><Compass size={18} />{label}<ChevronRight size={16} className="ml-auto" /></p>
      </div>
    </div>
  );
}

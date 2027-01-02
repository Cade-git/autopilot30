import { Bookmark, ChevronRight, Compass, Copy, Ellipsis, EllipsisVertical, Menu, Share, SquarePlus } from "lucide-react";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { APP_NAME, SITE_URL } from "@/lib/config";

/** What somebody can type into a browser. */
export const HOST = new URL(SITE_URL).host;

/** Drawn and simplified, and silent: the words beside a picture carry the meaning. One height, so the steps don't jump. The shortest screens keep the words only. */
const Picture = ({ children }: { children: ReactNode }) => (
  <div aria-hidden="true" className="pointer-events-none grid min-h-[152px] select-none place-items-center rounded-inner bg-inset p-2 text-sm [@media(max-height:600px)]:min-h-0 [@media(max-height:500px)]:hidden">{children}</div>
);

const Panel = ({ children }: { children: ReactNode }) => (
  <div className="w-full max-w-[288px] overflow-hidden rounded-control border border-line bg-surface">{children}</div>
);

const Row = ({ on = false, children }: { on?: boolean; children: ReactNode }) => (
  <p className={`flex min-h-10 items-center justify-between gap-2 px-3 [@media(max-height:600px)]:min-h-8 ${on ? "bg-brand-tint font-semibold text-link" : "text-muted"}`}>{children}</p>
);

const Tile = ({ children }: { children: ReactNode }) => (
  <span className="grid size-12 place-items-center rounded-control border border-line bg-surface text-action [@media(max-height:600px)]:size-10">{children}</span>
);

/** Share in view, or behind the three dots. In Chrome it sits in the address bar. */
export function SharePicture({ inAddressBar }: { inAddressBar: boolean }) {
  return (
    <Picture>
      {inAddressBar ? (
        <div className="flex w-full max-w-[288px] items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-4 pr-1.5">
          <span className="flex-1 truncate text-muted">{HOST}</span>
          <span className="grid size-9 place-items-center rounded-full bg-action text-white ring-4 ring-brand-tint"><Share size={20} /></span>
        </div>
      ) : (
        <div className="flex items-center gap-3 text-center">
          <div className="grid justify-items-center gap-1.5">
            <Tile><Share size={24} /></Tile>
            <span className="text-caption font-semibold">Share</span>
          </div>
          <span className="text-caption text-muted">or</span>
          <div className="grid justify-items-center gap-1.5">
            <span className="flex items-center gap-1 text-muted"><Tile><Ellipsis size={24} /></Tile><ChevronRight size={16} /><Tile><Share size={24} /></Tile></span>
            <span className="text-caption font-semibold">••• then Share</span>
          </div>
        </div>
      )}
    </Picture>
  );
}

export const ShareMenuPicture = () => (
  <Picture>
    <Panel>
      <Row>Copy <Copy size={18} /></Row>
      <Row on>Add to Home Screen <SquarePlus size={18} /></Row>
      <Row>Add Bookmark <Bookmark size={18} /></Row>
    </Panel>
  </Picture>
);

export const AddPicture = () => (
  <Picture>
    <Panel>
      <Row>Cancel <span className="rounded-full bg-action px-3.5 py-1 text-caption font-semibold text-white">Add</span></Row>
      <div className="flex items-center gap-3 border-t border-line px-3 py-2 [@media(max-height:600px)]:py-1">
        <BrandMark className="size-9" />
        <span className="grid text-left"><span className="font-semibold">{APP_NAME}</span><span className="text-micro text-muted">{HOST}</span></span>
      </div>
      <div className="border-t border-line text-ink">
        <p className="flex min-h-10 items-center justify-between px-3 [@media(max-height:600px)]:min-h-8">Open as Web App <span className="flex h-5 w-9 justify-end rounded-full bg-action p-0.5"><span className="size-4 rounded-full bg-surface" /></span></p>
      </div>
    </Panel>
  </Picture>
);

/** A browser's or an app's own menu. `leaves` is a row that opens another app, `lines` is Samsung's menu button. */
export function MenuPicture({ row, leaves = false, lines = false }: { row: string; leaves?: boolean; lines?: boolean }) {
  const Button = leaves ? Ellipsis : lines ? Menu : EllipsisVertical;
  return (
    <Picture>
      <Panel>
        <Row>{HOST} <span className="grid size-8 place-items-center rounded-full bg-action text-white"><Button size={18} /></span></Row>
        <Row on>{row} {leaves ? <Compass size={18} /> : <SquarePlus size={18} />}</Row>
      </Panel>
    </Picture>
  );
}

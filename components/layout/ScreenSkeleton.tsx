import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { APP_NAME } from "@/lib/config";

export const MAIN_CLASS = "mx-auto max-w-xl space-y-4 px-4 pb-[calc(112px+env(safe-area-inset-bottom))] pt-4 lg:max-w-6xl lg:px-10 lg:pb-16";

const Bone = ({ className }: { className: string }) => <div className={`animate-pulse rounded-card bg-line/70 ${className}`} />;
/** The size of a row of sliding pills. */
const Pills = () => <Bone className="h-14 !rounded-full" />;
const Title = ({ children }: { children: string }) => <p className="screen-title">{children}</p>;

/** Same order and rough sizes as the real screens, so nothing jumps when the content arrives. */
const SHAPES: Record<string, ReactNode> = {
  "/today": (
    <>
      <div className="space-y-3">
        <Bone className="h-9 w-48 !rounded-control" />
        <Bone className="h-4 w-36 !rounded-control" />
        <Pills />
        <Bone className="h-2" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
        <div className="space-y-4"><Bone className="h-44" /><Bone className="h-80" /></div>
        <div className="space-y-4"><Bone className="h-56" /><Bone className="h-52" /></div>
      </div>
    </>
  ),
  "/meals": (
    <>
      <Title>Meals</Title>
      <Bone className="h-10 !rounded-control" />
      <Pills />
      <div className="space-y-3"><Pills /><Pills /><Bone className="h-[102px]" /><Bone className="h-64" /><Bone className="h-64" /></div>
    </>
  ),
  "/groceries": (
    <>
      <div className="space-y-2"><Bone className="h-8 w-56 !rounded-control" /><Bone className="h-4 w-20 !rounded-control" /></div>
      <Pills />
      <div className="flex items-center justify-between"><Bone className="h-5 w-28 !rounded-control" /><Bone className="h-11 w-24 !rounded-full" /></div>
      <Bone className="h-1.5" />
      <div className="grid items-start gap-4 lg:grid-cols-2"><Bone className="h-96" /><Bone className="h-80" /></div>
    </>
  ),
  "/progress": (
    <>
      <Title>Progress</Title>
      <Bone className="h-48" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {[1, 2, 3, 4].map((tile) => <Bone key={tile} className="h-[86px] lg:h-24" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6"><Bone className="h-72" /><Bone className="h-80" /></div>
    </>
  ),
  "/settings": (
    <>
      <Title>Settings</Title>
      <Bone className="h-[82px]" />
      <div className="space-y-2"><Bone className="h-4 w-20 !rounded-control" /><Bone className="h-72" /></div>
      <div className="space-y-2"><Bone className="h-4 w-20 !rounded-control" /><Bone className="h-64" /></div>
    </>
  ),
};

/** What a tab shows until its data is there: the real frame, with quiet shapes where the content will be. */
export function ScreenSkeleton({ pathname }: { pathname: string }) {
  return (
    <div className="min-h-dvh lg:pl-60">
      <p role="status" className="sr-only">Loading</p>
      <div aria-hidden>
        <div className="app-topbar sticky top-0 z-20 border-b border-line pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex min-h-14 max-w-xl items-center gap-2 px-4 font-serif text-[17px] font-medium tracking-[-0.04em] sm:text-lg lg:hidden">
            <BrandMark className="size-7" />
            {APP_NAME}
          </div>
          <div className="hidden min-h-14 lg:block" />
        </div>
        <div className={MAIN_CLASS}>
          {SHAPES[pathname] ?? <><Bone className="h-8 w-40 !rounded-control" /><Bone className="h-40" /><Bone className="h-28" /></>}
        </div>
        {/* Where the tab bar and, on desktop, the side rail appear. */}
        <div className="glass-nav fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto h-16 max-w-[448px] rounded-full lg:hidden" />
        <div className="fixed inset-y-0 left-0 hidden w-60 border-r border-line bg-surface lg:block" />
      </div>
    </div>
  );
}

import { CalendarCheck, Settings, ShoppingCart, TrendingDown, Utensils } from "lucide-react";
import type { ReactNode } from "react";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { PaceNote } from "@/components/progress/PaceNote";
import { WaterWeightCard } from "@/components/progress/WaterWeightCard";
import { DAY_PILLS_FIT_CLASS } from "@/components/today/todayLayout";
import { BrandMark } from "@/components/ui/BrandMark";
import { APP_NAME } from "@/lib/config";

/** Meals and Groceries are lists with two columns on a tablet, so they and their top bar take more of its width. */
export const pageWidth = (pathname: string | null) =>
  `mx-auto max-w-xl px-4 lg:max-w-6xl lg:px-10 ${pathname === "/meals" || pathname === "/groceries" ? "md:max-w-3xl md:px-8" : ""}`;
export const mainClass = (pathname: string | null) => `${pageWidth(pathname)} space-y-4 tab-screen-end pt-4`;

/** The four tabs as the tab bar and the desktop rail draw them, so neither arrives empty and fills in later. */
const TABS = [["Today", CalendarCheck], ["Meals", Utensils], ["Groceries", ShoppingCart], ["Progress", TrendingDown]] as const;

/** A quiet shape where something will be. It holds still for people who asked for less motion. */
const Bone = ({ className }: { className: string }) => <div className={`animate-pulse rounded-card bg-line/70 motion-reduce:animate-none ${className}`} />;
/** A line of text: the bone is the size of the words, the box the size of the line. */
const Line = ({ box, className }: { box: string; className: string }) => (
  <div className={`flex items-center ${box}`}><Bone className={`!rounded-full ${className}`} /></div>
);
/** The size of a row of sliding pills. */
const Pills = ({ className = "" }: { className?: string }) => <Bone className={`h-14 !rounded-full ${className}`} />;
const Title = ({ children, className = "" }: { children: string; className?: string }) => <p className={`screen-title ${className}`}>{children}</p>;
/** Progress's first card: its last line is the same for everybody, so it is there from the first paint. */
const PaceCard = ({ className }: { className: string }) => (
  <div className={`surface-card flex flex-col rounded-card p-4 ${className}`}>
    <Line box="h-5" className="h-3 w-32" />
    <Line box="mt-1 h-[35px]" className="h-6 w-40" />
    <Bone className="mt-3 h-1.5 !rounded-full" />
    <PaceNote className="mt-auto" />
  </div>
);
/** A titled card of rows, as in Settings. */
const Group = ({ className }: { className: string }) => (
  <div>
    <Line box="mb-2 h-[18px] px-1" className="h-3 w-20" />
    <Bone className={className} />
  </div>
);

/**
 * The same blocks, in the same places and sizes, as each screen has when it opens, measured on the real screens at
 * 320, 375, 390, 430, 768 and 1280 wide. Change a screen's first view and its shape here changes with it.
 */
const SHAPES: Record<string, ReactNode> = {
  "/today": (
    <>
      {/* Narrow phones have a line for the dinner to come under the date. */}
      <div className="h-[108px] max-[359px]:-mb-[9px] max-[359px]:-mt-3 min-[360px]:h-[112px] min-[390px]:h-[60px] lg:h-16">
        <Line box="h-11" className="h-6 w-44" />
        <Line box="-mt-1 h-5 lg:mt-0" className="h-3 w-40" />
        <Line box="h-11 min-[360px]:mt-2 min-[390px]:hidden" className="h-4 w-56 max-w-full" />
      </div>
      {/* The row of day pills, from day 2 on: the same script knows whether it is there. */}
      <div data-opening-pills="" className="!mt-2 hidden"><Pills className={`lg:max-w-md ${DAY_PILLS_FIT_CLASS}`} /></div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
        <div className="space-y-3">
          {/* The meal card. Its photo is on the phone already: a script in <head> puts it here (lib/ui/openingPhoto.ts). */}
          <div className="surface-card h-[291px] overflow-hidden rounded-card p-4 min-[360px]:h-[355px] min-[360px]:p-5 sm:h-[387px] lg:h-[403px]">
            <Line box="-mt-4 h-11 min-[360px]:-mt-1.5" className="h-3 w-32" />
            <div className="flex h-24 items-center gap-3 max-[359px]:-mt-1 min-[360px]:h-32 min-[360px]:gap-4 sm:h-40 sm:gap-5 lg:h-44">
              <div data-opening-photo="" className="photo-well size-24 shrink-0 rounded-control shadow-control ring-1 ring-black/[0.06] min-[360px]:size-32 sm:size-40 lg:size-44" />
              <div className="min-w-0 flex-1 space-y-2.5"><Bone className="h-5 w-full max-w-44 !rounded-full" /><Bone className="h-5 w-2/3 max-w-32 !rounded-full" /><Bone className="h-3 w-24 !rounded-full" /></div>
            </div>
            <Bone className="mt-2.5 h-12 !rounded-full min-[360px]:mt-3 min-[360px]:h-[52px]" />
          </div>
          <Bone className="h-[371px] min-[360px]:h-[384px] min-[430px]:h-[327px] sm:h-[307px]" />
        </div>
        <div className="space-y-4"><Bone className="h-[225px]" /><Bone className="h-[205px]" /></div>
      </div>
    </>
  ),
  "/meals": (
    <>
      {/* Narrow and short phones pull the title, the note and the pills closer, as the screen does. */}
      <Title className="max-[359px]:-mt-2 [@media(max-height:700px)]:-mt-2">Meals</Title>
      {/* The same for everybody, so it is here from the first paint. */}
      <AllergenNote className="max-[359px]:!mt-1.5 [@media(max-height:700px)]:!mt-1.5" />
      <Pills className="max-[359px]:!mt-2.5 sm:max-w-[539px] lg:max-w-[611px] [@media(max-height:700px)]:!mt-2.5" />
      <div className="space-y-3 max-[359px]:!mt-2 max-[359px]:space-y-2 [@media(max-height:700px)]:!mt-2 [@media(max-height:700px)]:space-y-2">
        {/* From a tablet up the week and its days share a row, and so do the day's name and its numbers. */}
        <div className="flex flex-col gap-3 max-[359px]:gap-2 [@media(max-height:700px)]:gap-2 md:flex-row md:items-center md:!gap-3">
          <Pills className="w-full sm:max-w-[399px] md:max-w-[359px] xl:max-w-[399px]" />
          <Bone className="h-[60px] w-full !rounded-full sm:max-w-[358px] md:max-w-[323px] xl:max-w-[358px]" />
        </div>
        <div className="h-[66px] px-1 pt-1 max-[359px]:!h-[62px] max-[359px]:!pt-0 md:!h-7 md:flex md:gap-4 [@media(max-height:700px)]:!h-[62px] [@media(max-height:700px)]:!pt-0 md:[@media(max-height:700px)]:!h-6">
          <Line box="h-7 md:h-6" className="h-5 w-40" />
          <Line box="h-5 md:h-6" className="h-3 w-56 max-w-full" />
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:gap-4">
          {[1, 2, 3, 4].map((card) => <Bone key={card} className={`${card === 1 ? "h-[246px]" : "h-[222px]"} min-[360px]:h-[178px] sm:h-[194px] md:h-[178px] xl:h-[194px]`} />)}
        </div>
      </div>
    </>
  ),
  "/groceries": (
    <>
      <div className="flex h-[50px] items-start justify-between gap-3 lg:h-[62px]">
        <div>
          <Line box="h-[30px] lg:h-[42px]" className="h-6 w-48 lg:h-8 lg:w-72" />
          <Line box="mt-0.5 h-[18px]" className="h-3 w-20" />
        </div>
        <Bone className="h-11 w-[46px] shrink-0 !rounded-full min-[360px]:w-[97px]" />
      </div>
      <Pills className="max-[359px]:!mt-2 max-[359px]:!h-[50px]" />
      <div className="!mt-2 max-[359px]:!mt-0">
        {/* The count and its bar, then the aisles: one column on a phone, two from tablet width, as the list has them. */}
        <div className="relative flex h-11 items-center justify-between gap-3">
          <Bone className="h-3 w-20 !rounded-full" /><Bone className="h-7 w-28 !rounded-full" />
          <Bone className="absolute inset-x-0 bottom-0 h-1 !rounded-full" />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-4"><Bone className="h-[172px] min-[360px]:h-[160px]" /><Bone className="h-[676px] min-[360px]:h-[616px]" /></div>
          <div className="hidden space-y-4 md:block"><Bone className="h-[673px]" /><Bone className="h-[118px]" /></div>
        </div>
      </div>
    </>
  ),
  "/progress": (
    <>
      <Title>Progress</Title>
      {/* Before the first weigh-in. The script in <head> puts the second shape here instead once there is one. */}
      <div data-outline-new="" className="space-y-4">
        <PaceCard className="h-[185px] sm:h-[169px]" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6">
          <div className="space-y-4"><Bone className="h-[287px] min-[360px]:h-[243px] [@media(max-height:600px)]:!h-[166px]" /><WaterWeightCard /></div>
          <div className="space-y-4"><Bone className="h-[331px]" /><Bone className="h-36 min-[430px]:h-[124px]" /></div>
        </div>
      </div>
      <div data-outline-logged="" className="hidden space-y-4">
        <PaceCard className="h-[209px] sm:h-[193px]" />
        <Bone className="h-[154px] sm:h-[90px]" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6">
          <div className="space-y-4"><Bone className="h-[339px] min-[375px]:h-[319px]" /><WaterWeightCard /></div>
          <div className="space-y-4"><Bone className="h-[355px]" /><Bone className="h-36 min-[430px]:h-[124px]" /></div>
        </div>
      </div>
    </>
  ),
  "/settings": (
    <>
      <Title>Settings</Title>
      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
        {/* Account card over both columns. Your plan, Reminders, Account. Then Subscription and Legal & Support. */}
        <Bone className="h-[118px] min-[360px]:h-[98px] min-[390px]:h-[82px] lg:col-span-2" />
        <div className="space-y-4">
          <Group className="h-[208px]" />
          <Group className="h-[90px] min-[430px]:h-[70px]" />
          <Group className="h-[264px]" />
        </div>
        <div className="space-y-4">
          <Group className="h-[184px] min-[390px]:h-[164px] min-[430px]:h-[144px]" />
          <Group className="h-[610px] min-[360px]:h-[565px] min-[390px]:h-[544px] min-[430px]:h-[521px] sm:h-[476px] lg:h-[498px]" />
          <Group className="h-[54px]" />
          <Line box="h-5 justify-center" className="h-3 w-28" />
        </div>
      </div>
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
          {/* The real bar's own row: the name, the day count's place on every tab but Today, and the Settings gear. */}
          <div className={`${pageWidth(pathname)} flex min-h-14 items-center justify-between gap-2`}>
            <div className="flex min-w-0 items-center gap-2 font-serif text-callout font-medium tracking-[-0.04em] sm:text-lg">
              <BrandMark className="size-7 lg:hidden" />
              <span className="lg:hidden">{APP_NAME}</span>
              {pathname !== "/today" && <Bone className="h-3 w-16 !rounded-full" />}
            </div>
            <span className="grid size-11 place-items-center text-ink/40"><Settings size={20} /></span>
          </div>
        </div>
        <div className={mainClass(pathname)}>
          {SHAPES[pathname] ?? <><Bone className="h-8 w-40 !rounded-control" /><Bone className="h-40" /><Bone className="h-28" /></>}
        </div>
        {/* Where the tab bar and, on desktop, the side rail appear: the same place and height as the real ones. */}
        <div className="glass-nav fixed inset-x-3 bottom-[calc(var(--tabbar-gap)+var(--safe-bottom))] z-30 mx-auto flex h-[var(--tabbar-h)] max-w-[448px] rounded-full p-[5px] shadow-float lg:hidden">
          {TABS.map(([label, Icon]) => (
            <span key={label} className="flex flex-1 flex-col items-center justify-center gap-0.5 text-micro font-semibold text-ink/40"><Icon size={22} strokeWidth={2} />{label}</span>
          ))}
        </div>
        <div className="fixed inset-y-0 left-0 hidden w-60 border-r border-line bg-surface p-4 lg:block">
          <div className="mb-6 mt-2 flex min-h-11 items-center gap-2 px-3 font-serif text-xl font-medium tracking-[-0.05em]"><BrandMark className="size-8" />{APP_NAME}</div>
          <div className="flex flex-col gap-1 border border-transparent">
            {TABS.map(([label, Icon]) => (
              <span key={label} className="flex min-h-12 items-center gap-3 px-4 text-body-sm font-semibold text-ink/40"><Icon size={22} strokeWidth={2} />{label}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

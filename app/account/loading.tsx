const bone = "animate-pulse bg-line/70 motion-reduce:animate-none";

/**
 * Shown the moment "Account details" is tapped, in the shape of the page that follows.
 * The heights are the real cards', measured at each width: on narrow phones the email and the subscription note wrap.
 */
export default function AccountLoading() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-10 pt-[calc(8px+env(safe-area-inset-top))] lg:max-w-xl lg:pt-6">
      <p role="status" className="sr-only">Loading</p>
      <div aria-hidden>
        <div className="flex min-h-11 items-center"><div className={`${bone} h-4 w-36 rounded-full`} /></div>
        <p className="screen-title mt-3">Your account</p>
        <div className={`${bone} mt-4 h-[118px] rounded-card min-[390px]:h-[96px] sm:h-[82px]`} />
        <div className="mb-2 mt-6 flex h-[18px] items-center px-1"><div className={`${bone} h-3 w-24 rounded-full`} /></div>
        <div className={`${bone} h-[184px] rounded-card min-[390px]:h-[164px] min-[430px]:h-[144px]`} />
        <div className={`${bone} mt-4 h-[107px] rounded-card`} />
      </div>
    </main>
  );
}

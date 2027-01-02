"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { WarmLink } from "@/components/layout/WarmLink";
import { afterIdle } from "@/lib/idle";

/**
 * Get Started: the quiz is loaded ahead, so the tap opens it at once. Only after the page's own load event, so it never
 * competes with the photo, and not on data saver, where the first touch starts it instead.
 */
export function StartLink(props: Omit<ComponentProps<typeof WarmLink>, "warm">) {
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let stop = () => {};
    const start = () => { stop = afterIdle(() => setWarm(true)); };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => { window.removeEventListener("load", start); stop(); };
  }, []);
  return <WarmLink {...props} warm={warm} />;
}

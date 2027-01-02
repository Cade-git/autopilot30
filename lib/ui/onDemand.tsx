"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { failureText, useToast } from "@/components/ui/Toast";
import { reloadIfOutdated } from "../update";

/**
 * A sheet, or another part only a tap opens, that is its own small download. `warm` fetches it ahead once the page is
 * quiet, so a tap finds it here and opens it in the same frame. Without a connection the tap says so and lets go.
 */
export function onDemand<P extends object>(load: () => Promise<ComponentType<P>>) {
  let here: ComponentType<P> | null = null;
  const warm = async () => {
    here ??= await load();
  };

  /** True once the part is wanted and here. For one that opens in place: it grows when there is something to show. */
  function useHere(wanted: boolean, letGo?: () => void): boolean {
    const [, setArrived] = useState(false);
    const toast = useToast();
    const close = useRef(letGo);
    useEffect(() => {
      close.current = letGo;
    });
    useEffect(() => {
      if (!wanted || here) return;
      let gone = false;
      warm().then(() => {
        if (!gone) setArrived(true);
      }, () => {
        if (gone) return;
        close.current?.();
        toast(failureText("offline"));
        void reloadIfOutdated();
      });
      return () => {
        gone = true;
      };
    }, [wanted, toast]);
    return wanted && here !== null;
  }

  function OnDemand(props: P) {
    const ready = useHere(true, (props as { onClose?: () => void }).onClose);
    const Part = here;
    return ready && Part ? <Part {...props} /> : null;
  }

  return { OnDemand, useHere, warm: () => void warm().catch(() => {}) };
}

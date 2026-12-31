"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { failureText, useToast } from "@/components/ui/Toast";
import { reloadIfOutdated } from "../update";

/**
 * A sheet that is its own small download, for the ones few people open. `warm` fetches it ahead once the page is quiet,
 * so a tap finds it here and opens it in the same frame. Without a connection the tap says so and lets go.
 */
export function onDemand<P extends { onClose: () => void }>(load: () => Promise<ComponentType<P>>) {
  let here: ComponentType<P> | null = null;
  const warm = async () => {
    here ??= await load();
  };

  function OnDemand(props: P) {
    const [Sheet, setSheet] = useState(() => here);
    const toast = useToast();
    const close = useRef(props.onClose);
    useEffect(() => {
      close.current = props.onClose;
    });
    useEffect(() => {
      if (here) return;
      let gone = false;
      warm().then(() => {
        if (!gone) setSheet(() => here);
      }, () => {
        if (gone) return;
        close.current();
        toast(failureText("offline"));
        void reloadIfOutdated();
      });
      return () => {
        gone = true;
      };
    }, [toast]);
    return Sheet ? <Sheet {...props} /> : null;
  }

  return { OnDemand, warm: () => void warm().catch(() => {}) };
}

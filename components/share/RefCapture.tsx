"use client";

import { useEffect } from "react";
import { captureRefFromSearch } from "@/lib/sharePlan";

/** Saves `?ref=` from the landing URL so sign-up can attach it later. */
export function RefCapture() {
  useEffect(() => {
    captureRefFromSearch(window.location.search);
  }, []);
  return null;
}

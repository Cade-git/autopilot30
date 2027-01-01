"use client";

import { useEffect, useState } from "react";
import { readChoice, type Choice } from "@/lib/insights/choice";
import { CHOICE_EVENT } from "@/lib/insights/forget";

/** What they chose about being counted. Undefined until the page is up, null when they weren't asked yet. */
export function useChoice(): Choice | null | undefined {
  const [choice, setChoice] = useState<Choice | null>();
  useEffect(() => {
    const read = () => setChoice(readChoice());
    read();
    window.addEventListener(CHOICE_EVENT, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(CHOICE_EVENT, read); window.removeEventListener("storage", read); };
  }, []);
  return choice;
}

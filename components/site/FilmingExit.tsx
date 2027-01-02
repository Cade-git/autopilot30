"use client";

import { useEffect } from "react";
import { stopDemoSession, stopFilmingSession } from "@/lib/hiddenSessions";

/** Visiting the sales page without a hidden entry query leaves filming and demo so real users never stay in them. */
export function FilmingExit() {
  useEffect(() => {
    stopFilmingSession();
    stopDemoSession();
  }, []);
  return null;
}

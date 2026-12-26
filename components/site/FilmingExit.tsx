"use client";

import { useEffect } from "react";
import { stopFilmingSession } from "@/lib/filming";

/** Visiting the sales page without `?demo=1` leaves filming so real users never stay in it. */
export function FilmingExit() {
  useEffect(() => {
    stopFilmingSession();
  }, []);
  return null;
}

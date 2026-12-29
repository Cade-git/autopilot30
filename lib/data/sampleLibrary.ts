import type { FastFoodOrder, Meal } from "../types";
import { libraryLoaded, setLibrary } from "./library";
import sample from "./sampleLibrary.json";

/** Real meals for the signed-out pages, so visitors don't download the whole library. Import this before planning there. */
if (!libraryLoaded()) setLibrary({ version: "sample", meals: sample.meals as Meal[], fastFood: sample.fastFood as unknown as FastFoodOrder[] });

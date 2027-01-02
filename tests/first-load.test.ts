import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ENDINGS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];
const resolve = (from: string, name: string): string | undefined => {
  const at = name.startsWith("@/") ? name.slice(2) : name.startsWith(".") ? path.posix.join(path.posix.dirname(from), name) : null;
  return at === null ? undefined : ENDINGS.map((end) => at + end).find((file) => fs.existsSync(file) && fs.statSync(file).isFile());
};

/** Every file that comes along with one: what it imports, and what that imports. `import()` and types don't count. */
function comesWith(entry: string): Set<string> {
  const files = new Set([entry]);
  for (const file of files) {
    const code = fs.readFileSync(file, "utf8");
    for (const [, names = "", name] of code.matchAll(/^(?:import|export)\s+(?:([^;"']*?)\s*from\s*)?["']([^"']+)["']/gm)) {
      const all = /^\{([^}]*)\}$/.exec(names)?.[1].split(",").map((one) => one.trim()).filter(Boolean);
      if (/^type\b/.test(names) || (all?.length && all.every((one) => one.startsWith("type ")))) continue;
      const found = resolve(file, name);
      if (found) files.add(found);
    }
  }
  return files;
}

/** Only a tap opens these, or another page uses them. They are fetched once the screen is quiet (lib/ui/onDemand.tsx). */
const AFTER_A_TAP = ["components/meals/MealDetails.tsx", "components/meals/SwapMealSheet.tsx", "components/meals/MealSheet.tsx", "components/meals/RecipeImport.tsx", "components/meals/RecipeImportReview.tsx", "components/today/OffPlanSheet.tsx", "components/today/BonusWorkoutSheet.tsx", "lib/logic/pushSchedule.ts"];

describe("what a tab downloads before it draws", () => {
  it.each(["Today", "Meals"])("leaves out of %s what only a tap opens", (screen) => {
    const files = comesWith(`components/screens/${screen}.tsx`);
    expect(files.size).toBeGreaterThan(50); // it does follow the imports
    expect(AFTER_A_TAP.every((file) => fs.existsSync(file))).toBe(true);
    expect(AFTER_A_TAP.filter((file) => files.has(file))).toEqual([]);
  });

  it("keeps the recipe's hand sizes, the restaurants and the import off Today", () => {
    const files = comesWith("components/screens/Today.tsx");
    expect(["lib/portionCues.ts", "lib/data/fastFoodContents.ts", "lib/recipeImport.ts", "components/meals/RecipePlanControl.tsx"].filter((file) => files.has(file))).toEqual([]);
  });

  it("does not bring the outline of a screen with the route and again with the app", () => {
    const files = comesWith("components/layout/TabRoute.tsx");
    expect(files.has("components/layout/tabScreens.tsx")).toBe(true); // so the page's HTML asks for its screen at once
    expect(files.has("components/layout/ScreenSkeleton.tsx")).toBe(false);
  });
});

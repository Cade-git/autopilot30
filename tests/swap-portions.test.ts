import { describe, expect, it } from "vitest";
import { markEstimatedServings, parseIngredientLine, parseQuantityPrefix, parseRecipeText } from "@/lib/logic/customRecipes";

describe("recipe quantity parsing", () => {
  it("reads mixed numbers, slash fractions, and unicode vulgar fractions", () => {
    expect(parseQuantityPrefix("1½ cup yogurt")).toEqual({ qty: 1.5, rest: "cup yogurt" });
    expect(parseQuantityPrefix("1/2 onion")).toEqual({ qty: 0.5, rest: "onion" });
    expect(parseQuantityPrefix("1 1/2 cups rice")).toEqual({ qty: 1.5, rest: "cups rice" });
    expect(parseIngredientLine("1½ cup Greek yogurt")).toMatchObject({ qty: 1.5, unit: "cup", name: "Greek yogurt" });
    expect(parseIngredientLine("1/2 onion")).toMatchObject({ qty: 0.5, unit: "count", name: "onion" });
    expect(parseIngredientLine("1 1/2 cups rice")).toMatchObject({ qty: 1.5, unit: "cup", name: "rice" });
  });

  it("flags estimated servings when Gemini-style data has no explicit yield", () => {
    const flagged = markEstimatedServings(parseRecipeText("Turkey Chili\nServes 6\n1 onion"), "Turkey Chili\n1 onion");
    expect(flagged.servingsEstimated).toBe(true);
    const explicit = markEstimatedServings({ ...parseRecipeText("Turkey Chili\n1 onion"), servings: 6 }, "Serves 6");
    expect(explicit.servingsEstimated).toBe(false);
  });
});

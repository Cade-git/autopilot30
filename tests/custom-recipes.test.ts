import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/recipes/parse/route";
import {
  customRecipeToMeal,
  emptyRecipeDraft,
  normalizeCustomRecipes,
  parseRecipeText,
  recommendPortionMultiplier,
} from "@/lib/logic/customRecipes";
import { generatePlan, getMeal, mealsForPlan, setCustomMeals } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";

const PASTE = `Greek yogurt bowl
Servings: 1
Prep: 5
Calories: 330
Protein: 28
Carbs: 42
Fat: 5
Fiber: 5

Ingredients
1 cup Greek yogurt
0.5 cup berries

Steps
1. Add yogurt to a bowl.
2. Top with berries.`;

describe("custom recipe parsing", () => {
  it("parses pasted recipe text into an editable draft", () => {
    const draft = parseRecipeText(PASTE);
    expect(draft.title).toMatch(/Greek yogurt bowl/i);
    expect(draft.calories).toBe(330);
    expect(draft.proteinG).toBe(28);
    expect(draft.ingredients.length).toBeGreaterThanOrEqual(2);
    expect(draft.steps.length).toBeGreaterThanOrEqual(2);
  });

  it("falls back to a text parser or template from POST /api/recipes/parse", async () => {
    const pasted = await POST(new Request("http://site.test/api/recipes/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json", host: "site.test" },
      body: JSON.stringify({ text: PASTE }),
    }));
    expect(pasted.status).toBe(200);
    const pastedJson = await pasted.json() as { recipe: { title: string }; source: string };
    expect(pastedJson.recipe.title).toMatch(/Greek yogurt/i);
    expect(["gemini", "text"]).toContain(pastedJson.source);

    const photo = await POST(new Request("http://site.test/api/recipes/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json", host: "site.test" },
      body: JSON.stringify({ imageBase64: "abc", mimeType: "image/jpeg" }),
    }));
    expect(photo.status).toBe(200);
    const photoJson = await photo.json() as { recipe: { title: string }; source: string; note?: string };
    expect(photoJson.recipe.title).toBeTruthy();
    if (photoJson.source === "template") expect(photoJson.note).toMatch(/template|paste/i);
  });
});

describe("portion auto-fit", () => {
  it("recommends a clean multiplier for calorie target and protein floor", () => {
    expect(recommendPortionMultiplier({ slot: "dinner", calories: 700, proteinG: 40 }, 1800, 140)).toBe(0.75);
    expect(recommendPortionMultiplier({ slot: "lunch", calories: 500, proteinG: 40 }, 1800, 140)).toBe(1);
    expect(recommendPortionMultiplier({ slot: "snack", calories: 180, proteinG: 12 }, 2000, 150)).toBe(1.5);
    expect([0.75, 1, 1.25, 1.5]).toContain(recommendPortionMultiplier({ slot: "breakfast", calories: 320, proteinG: 24 }, 1700, 130));
  });

  it("turns a saved recipe into a first-class plan meal", () => {
    const [recipe] = normalizeCustomRecipes([{
      ...emptyRecipeDraft("lunch"),
      id: "cr-test-recipe-01",
      title: "Turkey chili",
      source: "manual",
      portionMultiplier: 1.25,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    }]);
    const meal = customRecipeToMeal(recipe);
    expect(meal.id).toBe("cr-test-recipe-01");
    expect(meal.calories).toBe(Math.round(recipe.calories * 1.25));
    setCustomMeals([recipe]);
    expect(getMeal(recipe.id).name).toBe("Turkey chili");
    const plan = generatePlan(
      { dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" },
      mealsForPlan([recipe]),
    );
    expect(plan).toHaveLength(30);
    expect(isAppState({
      ...emptyState(),
      customRecipes: [recipe],
    })).toBe(true);
  });
});

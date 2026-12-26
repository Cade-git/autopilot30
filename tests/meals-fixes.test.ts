import { describe, expect, it } from "vitest";
import { MEALS } from "@/lib/data/meals";
import { getMeal } from "@/lib/plan";

const meal = (id: string) => getMeal(id);
const names = (id: string) => meal(id).ingredients.map((i) => i.name);
const steps = (id: string) => meal(id).steps.join(" ");

describe("post-test meal fixes", () => {
  it("aligns m18 with the corn-taco photo, name, ingredients, and steps", () => {
    const m18 = meal("m18");
    expect(m18.name).toBe("Shrimp Corn Tacos");
    expect(names("m18")).toEqual([
      "Frozen cooked shrimp",
      "Corn tortillas",
      "Shredded cabbage slaw",
      "Lime",
      "Plain nonfat Greek yogurt",
    ]);
    expect(names("m18").some((n) => /lettuce/i.test(n))).toBe(false);
    expect(steps("m18")).toMatch(/corn tortillas/i);
    expect(steps("m18")).not.toMatch(/lettuce/i);
    expect(m18.name).not.toMatch(/lettuce/i);
  });

  it("adds curry powder to m49 and matches the seasoning step", () => {
    expect(names("m49")).toContain("Curry powder");
    expect(meal("m49").ingredients.find((i) => i.name === "Curry powder")).toMatchObject({ qty: 1, unit: "tsp", aisle: "pantry_frozen" });
    expect(steps("m49")).toMatch(/curry powder/i);
    expect(steps("m49")).not.toMatch(/chili flakes/i);
  });

  it("adds fajita seasoning to m45", () => {
    expect(names("m45")).toContain("Fajita seasoning");
    expect(meal("m45").ingredients.find((i) => i.name === "Fajita seasoning")).toMatchObject({ qty: 1, unit: "tbsp", aisle: "pantry_frozen" });
    expect(steps("m45")).toMatch(/fajita seasoning/i);
  });

  it("adds sea salt to m53", () => {
    expect(names("m53")).toContain("Sea salt");
    expect(meal("m53").ingredients.find((i) => i.name === "Sea salt")).toMatchObject({ qty: 0.25, unit: "tsp", aisle: "pantry_frozen" });
    expect(steps("m53")).toMatch(/sea salt/i);
  });

  it("drops the pineapple alternative from m04", () => {
    expect(steps("m04")).toBe("Add the cottage cheese to a bowl. Top with berries. Eat — done in under 3 minutes.");
    expect(steps("m04")).not.toMatch(/pineapple/i);
    expect(names("m04")).toEqual(["Low-fat cottage cheese", "Mixed berries"]);
  });

  it("rounds m20 protein to 16 g and m23 calories to the 251 kcal USDA sum", () => {
    expect(meal("m20")).toMatchObject({ calories: 89, proteinG: 16 });
    expect(Number.isInteger(meal("m20").proteinG)).toBe(true);
    expect(meal("m23").calories).toBe(251);
    expect(MEALS.every((m) => Number.isInteger(m.proteinG) && Number.isInteger(m.calories))).toBe(true);
  });
});

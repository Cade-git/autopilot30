import { describe, expect, it } from "vitest";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { isDescribed } from "@/lib/data/fastFoodContents";
import { MEALS } from "@/lib/data/meals";
import { fastFoodAllowedByPrefs } from "@/lib/eatingOut";
import { shortTime, timeToMake, totalMinutes } from "@/lib/mealTime";

const kept = (...dislikes: string[]) => FAST_FOOD.filter((order) => fastFoodAllowedByPrefs(order, dislikes));
const names = (...dislikes: string[]) => kept(...dislikes).map((order) => `${order.chain} ${order.order}`);

describe("fast food leaves out the foods somebody avoids", () => {
  it("knows what is in every order we have, and hides one it doesn't know", () => {
    expect(FAST_FOOD.filter((order) => !isDescribed(order.id)).map((order) => order.id)).toEqual([]);
    const unknown = { ...FAST_FOOD[0], id: "ff-new", order: "Mystery Box", tip: undefined };
    expect(fastFoodAllowedByPrefs(unknown, ["gluten"])).toBe(false);
    expect(fastFoodAllowedByPrefs(unknown, [])).toBe(true);
  });

  it("shows no bun, breading or tortilla to somebody who avoids gluten, and keeps the lettuce wraps", () => {
    const left = names("gluten");
    expect(left.filter((name) => /sandwich|quarter|tender|finger|strips|quesadilla|taco|burger |bagel|muffin|roast beef(?!.*(tub|bowl))|teriyaki/i.test(name) && !/bowl|lettuce wrap|whataburger (garden|cobb)/i.test(name))).toEqual([]);
    expect(left).toContain("Five Guys Double burger in a lettuce wrap");
    expect(left).toContain("Jimmy John's Turkey Tom Unwich");
    expect(left).toContain("Chipotle Chicken Bowl");
  });

  it("goes by the meat, not only by the word in the name", () => {
    expect(names("beef").filter((name) => /quarter pounder|dave|barbacoa|butterburger|steak|roast beef|baconator|broccoli beef/i.test(name))).toEqual([]);
    expect(names("chicken").filter((name) => /chicken|nugget|tenders/i.test(name) && !/steak nuggets/i.test(name))).toEqual([]);
    expect(names("fish_seafood").filter((name) => /salmon|caesar/i.test(name))).toEqual([]);
    expect(names("eggs").filter((name) => /egg|baconator|croissan|omelet/i.test(name))).toEqual([]);
    expect(names("dairy").filter((name) => /cheese|parm|feta|provolone/i.test(name))).toEqual([]);
  });

  it("doesn't trip over a chain's name or over what is left off", () => {
    expect(names("spicy")).toContain("Panera Bread Caesar Salad with Chicken");
    expect(names("dairy")).toContain("Chipotle Chicken Bowl");
    expect(names("bread")).toContain("Panera Bread Green Goddess Cobb Salad with Chicken");
  });

  it("still leaves something for each choice on its own", () => {
    for (const chip of ["fish_seafood", "eggs", "dairy", "pork", "beef", "chicken", "tofu_soy", "mushrooms", "nuts", "spicy", "gluten", "avocado"]) expect(kept(chip).length, chip).toBeGreaterThan(5);
  });
});

describe("cooking times", () => {
  const time = (name: string) => MEALS.find((meal) => meal.name === name)!;
  it("counts the hours in the slow cooker, the oven and the fridge", () => {
    expect(timeToMake(time("Barbacoa Beef Bowls"))).toBe("20 min hands-on, 8 hr slow cooker");
    expect(timeToMake(time("Pot Roast with Potatoes and Carrots"))).toBe("30 min hands-on, 3 hr 15 min in all");
    expect(timeToMake(time("Overnight Oats"))).toBe("5 min, then overnight");
    expect(shortTime(time("Slow Cooker Salsa Chicken"))).toBe("6 hr slow cooker");
  });
  it("never says a meal is ready before its own steps are", () => {
    for (const meal of MEALS) if (meal.steps.some((step) => /\d hours?|slow cooker/i.test(step))) expect(totalMinutes(meal), meal.name).toBeGreaterThanOrEqual(90);
    expect(timeToMake(time("Beef Bourguignon"))).toBe("2 hr 30 min to make");
  });
});

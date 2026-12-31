import { SKIP_PROTECTED_PREVIEW, shouldSkipProtectedPreview } from "./env";
import { expect, test } from "./fixtures";

test.beforeEach(() => {
  test.skip(shouldSkipProtectedPreview(), SKIP_PROTECTED_PREVIEW);
});

async function continueQuiz(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: /^(Continue|See my plan)$/ }).click();
}

function statValue(page: import("@playwright/test").Page, label: string) {
  return page.getByText(label, { exact: true }).locator("xpath=preceding-sibling::p[1]");
}

/** Count-up tiles keep the landed figure in the accessibility tree and animate a second copy on top. */
async function readStat(page: import("@playwright/test").Page, label: string) {
  const tile = statValue(page, label);
  const counting = tile.locator("span[aria-hidden='true']");
  const text = (await counting.count()) > 0 ? await counting.innerText() : await tile.innerText();
  return Number(text.replace(/[^\d.]/g, ""));
}

async function statHasLanded(page: import("@playwright/test").Page, label: string) {
  const tile = statValue(page, label);
  const counting = tile.locator("span[aria-hidden='true']");
  if ((await counting.count()) === 0) return (await readStat(page, label)) > 0;
  const shown = (await counting.innerText()).trim();
  const landed = (await counting.locator("xpath=preceding-sibling::span[1]").innerText()).trim();
  return shown === landed;
}

test.describe("quiz", () => {
  test("age 17 shows the 18+ block and cannot continue", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Tell us your stats" })).toBeVisible();
    await page.getByRole("radio", { name: "Female" }).click();
    const age = page.getByRole("textbox", { name: "Age" });
    await age.fill("17");
    await age.blur();
    await expect(age).toHaveAccessibleDescription("Enter an age of 18 or older.");
    await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  test("walks valid answers to the sign-up screen without submitting", async ({ page, watch }) => {
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Tell us your stats" })).toBeVisible();
    await expect(page.getByText("Step 1 of 5")).toBeVisible();

    await page.getByRole("radio", { name: "Female" }).click();
    await page.getByLabel("Age").fill("32");
    await page.getByLabel("Height").fill("5");
    await page.getByLabel("Inches").fill("6");
    await page.getByLabel("Current weight").fill("180");
    await continueQuiz(page);

    await expect(page.getByRole("heading", { name: "What's your goal weight?" })).toBeVisible();
    await page.getByLabel("Goal weight").fill("155");
    await continueQuiz(page);

    await expect(page.getByRole("heading", { name: "How active are you right now?" })).toBeVisible();
    await page.getByRole("radio", { name: /Lightly active/ }).click();
    await continueQuiz(page);

    await expect(page.getByRole("heading", { name: "How do you like to eat?" })).toBeVisible();
    await page.getByRole("radio", { name: /Eat everything/ }).click();
    await page.getByRole("radio", { name: /3 meals \+ snack/ }).click();
    await continueQuiz(page);

    await expect(page.getByRole("heading", { name: "Foods you like or avoid" })).toBeVisible();
    await expect(page.getByText("Step 5 of 5")).toBeVisible();
    await page.getByRole("button", { name: "See my plan" }).click();

    await expect(page.getByRole("heading", { name: "Here's your first week" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Daily calories")).toBeVisible();
    await expect(page.getByText("Protein floor")).toBeVisible();
    await expect(page.getByText("Daily steps")).toBeVisible();

    // The reveal counts the tiles up from 0, so wait until each figure has landed.
    await expect.poll(() => statHasLanded(page, "Daily calories"), { timeout: 10_000 }).toBe(true);
    await expect.poll(() => statHasLanded(page, "Protein floor"), { timeout: 10_000 }).toBe(true);
    await expect.poll(() => statHasLanded(page, "Daily steps"), { timeout: 10_000 }).toBe(true);
    const calories = await readStat(page, "Daily calories");
    const protein = await readStat(page, "Protein floor");
    const steps = await readStat(page, "Daily steps");
    expect(calories, "calorie target should be plausible").toBeGreaterThanOrEqual(1200);
    expect(calories, "calorie target should be plausible").toBeLessThanOrEqual(3500);
    expect(protein, "protein floor should be plausible").toBeGreaterThanOrEqual(50);
    expect(protein, "protein floor should be plausible").toBeLessThanOrEqual(250);
    expect(steps, "step target should be plausible").toBeGreaterThanOrEqual(3000);
    expect(steps, "step target should be plausible").toBeLessThanOrEqual(20000);

    await page.getByRole("link", { name: /Create Free Account|Continue/ }).click();
    await expect(page).toHaveURL(/\/signin/);
    await expect(page.getByRole("heading", { name: /Create your (free )?account/ })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: /Agree to continue|Create (Free )?Account/ })).toBeVisible();

    expect(watch.consoleErrors, `console errors: ${watch.consoleErrors.join(" | ")}`).toEqual([]);
    expect(watch.failedRequests, `failed same-origin requests: ${watch.failedRequests.join(" | ")}`).toEqual([]);
  });
});

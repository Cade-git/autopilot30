import { SKIP_PROTECTED_PREVIEW, shouldSkipProtectedPreview } from "./env";
import { expect, test } from "./fixtures";

test.beforeEach(() => {
  test.skip(shouldSkipProtectedPreview(), SKIP_PROTECTED_PREVIEW);
});

async function continueQuiz(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: /^(Continue|See my plan)$/ }).click();
}

test.describe("quiz", () => {
  test("age 17 shows the 18+ block and cannot continue", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Tell us your stats" })).toBeVisible();
    await page.getByRole("radio", { name: "Female" }).click();
    await page.getByLabel("Age").fill("17");
    await page.getByLabel("Age").blur();
    await expect(page.getByText("Enter an age of 18 or older.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  test("walks valid answers to the sign-up screen without submitting", async ({ page, watch }) => {
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Tell us your stats" })).toBeVisible();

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

    await expect(page.getByRole("heading", { name: "Do you have gym access?" })).toBeVisible();
    await page.getByRole("radio", { name: /No gym/ }).click();
    await continueQuiz(page);

    await expect(page.getByRole("heading", { name: "How do you like to eat?" })).toBeVisible();
    await page.getByRole("radio", { name: /Eat everything/ }).click();
    await continueQuiz(page);

    await expect(page.getByRole("heading", { name: "How many meals a day?" })).toBeVisible();
    await page.getByRole("radio", { name: /3 meals \+ snack/ }).click();
    await continueQuiz(page);

    await expect(page.getByRole("heading", { name: "Foods you like or avoid" })).toBeVisible();
    await page.getByRole("button", { name: "See my plan" }).click();

    await expect(page.getByRole("heading", { name: "Here's your first week" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Daily calories")).toBeVisible();
    await expect(page.getByText("Protein floor")).toBeVisible();
    await expect(page.getByText("Daily steps")).toBeVisible();

    const calories = Number((await page.getByText("Daily calories").locator("xpath=preceding-sibling::p[1]").innerText()).replace(/,/g, ""));
    const protein = Number((await page.getByText("Protein floor").locator("xpath=preceding-sibling::p[1]").innerText()).replace(/[^\d.]/g, ""));
    const steps = Number((await page.getByText("Daily steps").locator("xpath=preceding-sibling::p[1]").innerText()).replace(/,/g, ""));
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
    // Clickwrap keeps the submit button on "Agree to continue" until the box is checked.
    await expect(page.getByRole("button", { name: /Agree to continue|Create (Free )?Account/ })).toBeVisible();
    // Read-only: leave the sign-up form empty and unsent.

    expect(watch.consoleErrors, `console errors: ${watch.consoleErrors.join(" | ")}`).toEqual([]);
    expect(watch.failedRequests, `failed same-origin requests: ${watch.failedRequests.join(" | ")}`).toEqual([]);
  });
});

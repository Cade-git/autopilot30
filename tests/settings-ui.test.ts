import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DELETE_FLOW_COPY,
  NUTRITION_ROWS,
  PROFILE_GOAL_ROWS,
  SETTINGS_COPY,
  canConfirmDelete,
  planBadge,
  showDeleteSubscriptionWarning,
  subscriptionRows,
} from "@/lib/settingsUi";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("delete-flow confirm button", () => {
  it("stays disabled until the input matches DELETE exactly", () => {
    expect(canConfirmDelete("")).toBe(false);
    expect(canConfirmDelete("delete")).toBe(false);
    expect(canConfirmDelete("DELETE ")).toBe(false);
    expect(canConfirmDelete("Delete")).toBe(false);
    expect(canConfirmDelete("DELETE")).toBe(true);
  });
});

describe("paywall-gated settings rows", () => {
  it("hides Manage, Cancel, and Refund links while the paywall is off", () => {
    expect(subscriptionRows(false)).toEqual({
      planValue: "Free beta",
      showManage: false,
      showRefunds: false,
      promise: null,
    });
    expect(planBadge(false, "yearly")).toBe("Free");
    expect(showDeleteSubscriptionWarning(false, true)).toBe(false);
  });

  it("shows refund copy and billing rows when the paywall is on", () => {
    const rows = subscriptionRows(true);
    expect(rows.showManage).toBe(true);
    expect(rows.showRefunds).toBe(true);
    expect(rows.promise).toBe("Cancel anytime in 1 tap · Easy refunds (support@easylean.app)");
    expect(planBadge(true, "yearly")).toBe("Yearly");
    expect(planBadge(true, "monthly")).toBe("Monthly");
    expect(showDeleteSubscriptionWarning(true, true)).toBe(true);
    expect(showDeleteSubscriptionWarning(true, false)).toBe(false);
  });
});

describe("settings layout contract", () => {
  it("builds Profile & Goals and Nutrition from config arrays and keeps invite out of Support", () => {
    expect(PROFILE_GOAL_ROWS.map((row) => row.label)).toEqual([
      "Current weight",
      "Goal weight",
      "Pace",
      "Daily step goal",
      "Calories & protein",
      "Review & adapt next month",
    ]);
    expect(NUTRITION_ROWS.map((row) => row.label)).toEqual(["Diet", "Meals per day", "Likes & dislikes"]);
    const page = read("app/settings/page.tsx");
    expect(page).toContain("PROFILE_GOAL_ROWS");
    expect(page).toContain("NUTRITION_ROWS");
    expect(page).toContain("SETTINGS_COPY.inviteTitle");
    expect(page).toContain("SETTINGS_COPY.inviteSubtext");
    expect(read("lib/settingsUi.ts")).toContain("Share your free plan link.");
    expect(page.indexOf("inviteTitle")).toBeLessThan(page.indexOf("SETTINGS_COPY.support"));
    expect(page).not.toContain("FoodPrefEditor");
    expect(read("app/settings/likes/page.tsx")).toContain("<FoodPrefEditor");
    expect(read("app/account/page.tsx")).toContain('redirect("/settings")');
    expect(read("app/settings/page.tsx")).toContain("shortBuildId()");
    expect(read("components/ui/Disclaimer.tsx")).toContain("APP_NAME");
    expect(DELETE_FLOW_COPY.step3Body).toBe("Type DELETE to permanently delete your account.");
    expect(SETTINGS_COPY.refundPromise).toContain("Cancel anytime in 1 tap");
  });
});

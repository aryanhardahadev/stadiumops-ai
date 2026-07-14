import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("operator accessibility", () => {
  test("has no critical or serious automated accessibility violations", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Demo context ready", { exact: true })).toHaveText("Demo context ready");
    const results = await new AxeBuilder({ page }).analyze();
    const critical = results.violations.filter(({ impact }) => impact === "critical");
    const serious = results.violations.filter(({ impact }) => impact === "serious");

    expect(critical, JSON.stringify(critical, null, 2)).toEqual([]);
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });

  test("exposes native, named controls for mode and operator decisions", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Demo context ready", { exact: true })).toHaveText("Demo context ready");

    const safeMode = page.getByRole("button", { name: "Safe Mode" });
    await expect(safeMode).toHaveAttribute("aria-pressed", /^(true|false)$/);
    await expect(safeMode).toHaveJSProperty("tagName", "BUTTON");
    await expect(page.getByRole("button", { name: /review approval/i })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Reject" })).toBeEnabled();
  });

  test("supports keyboard tabs, mode switching, compact review, and cancellation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByText("Demo context ready", { exact: true })).toHaveText("Demo context ready");

    const incoming = page.getByRole("tab", { name: /Incoming/ });
    const untriaged = page.getByRole("tab", { name: /Untriaged/ });
    await incoming.focus();
    await page.keyboard.press("ArrowRight");
    await expect(untriaged).toBeFocused();
    await expect(untriaged).toHaveAttribute("aria-selected", "true");
    await expect(incoming).toHaveAttribute("tabindex", "-1");

    const liveMode = page.getByRole("button", { name: "Live AI" });
    await liveMode.focus();
    await page.keyboard.press("Enter");
    await expect(liveMode).toHaveAttribute("aria-pressed", "true");

    const reviewView = page.getByRole("button", { name: /Review 2/ });
    await reviewView.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Review and act" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Close review panel" })).toBeFocused();

    await page.getByRole("button", { name: "Review approval" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Review approval" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Review and act" })).toHaveCount(0);
    await expect(reviewView).toBeFocused();
  });
});

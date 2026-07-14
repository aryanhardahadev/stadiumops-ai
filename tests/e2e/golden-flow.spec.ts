import { expect, test } from "@playwright/test";

test.describe("protected Gate B operator surface", () => {
  test("renders the evidence, policy, and human-approval boundary", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Demo context ready", { exact: true })).toBeVisible();

    await expect(page.getByText("StadiumOps AI", { exact: true })).toBeVisible();
    await expect(page.getByText("Operational stress", { exact: true })).toBeVisible();
    await expect(page.getByText(/not sensor-measured crowd density/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Correlation proposal" })).toBeVisible();
    await expect(page.getByRole("meter", { name: "Correlation confidence" })).toHaveAttribute(
      "aria-valuenow",
      "88",
    );
    await expect(page.getByText("Policy floor: Critical", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /review approval/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reject" })).toBeVisible();
  });

  test("completes correlation through backend resolution", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Demo context ready", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Review approval" }).click();
    await page.getByRole("button", { name: "Approve correlation" }).click();
    await expect(page.getByText("Critical", { exact: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "Review response plan" }).click();
    await page.getByRole("button", { name: "Approve response plan" }).click();
    await expect(page.getByRole("heading", { name: "Bilingual public draft" })).toBeVisible();
    await expect(page.getByText("Safe Mode", { exact: true }).last()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "English" })).not.toHaveValue("");
    await expect(page.getByRole("textbox", { name: "हिन्दी" })).not.toHaveValue("");

    await page.getByRole("button", { name: "Review communication" }).click();
    await page.getByRole("button", { name: "Approve communication" }).click();
    await page.getByRole("button", { name: "Run verified improvement scenario" }).click();
    await page.getByRole("button", { name: "Create fixture evidence & resolve" }).click();

    await expect(page.getByText("Incident resolved", { exact: true })).toBeVisible();
    await expect(page.getByText("6 unresolved", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Gate B Normal 0" })).toBeVisible();
    await expect(page.getByText("Lane obstructed", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Incident resolved with verified fixture evidence", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Run verified improvement scenario" })).toHaveCount(0);
  });

  test("rejecting correlation keeps immutable evidence in Untriaged", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Demo context ready", { exact: true })).toBeVisible();
    const originalEvidence = "Approach B stress is rising. Movement has slowed from the outer checkpoint to the accessibility lane.";

    await page.getByRole("button", { name: "Reject" }).click();
    await expect(page.getByText("R-108 has no pending correlation in this review", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: /Untriaged/ }).click();

    const rejectedReport = page.getByRole("button", { name: new RegExp(`${originalEvidence}.*Needs review`) });
    await expect(rejectedReport).toBeVisible();
    await rejectedReport.click();
    await expect(page.getByText(originalEvidence, { exact: true }).last()).toBeVisible();
  });
});

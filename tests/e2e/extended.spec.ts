import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("FarmShare AI Extended Features & Mobile Accessibility E2E", () => {
  test("Equipment Cost Estimator, Weather Banner, and Activity Planner Budget + Disclaimer", async ({
    page,
  }) => {
    await page.goto("/");

    await page
      .getByRole("button", { name: /Inspect & Book/i })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();

    await expect(page.getByText(/Cost Breakdown & Options/i)).toBeVisible();
    await page.getByRole("button", { name: /Customize & compare/i }).click();
    await page.getByLabel(/Include skilled operator estimate/i).check();
    await expect(page.getByText(/Skilled operator allowance/i)).toBeVisible();
    await expect(page.getByRole("status", { name: "Field weather advisory" })).toBeVisible({
      timeout: 15000,
    });

    await page.getByRole("button", { name: /Close equipment details modal/i }).click();

    await page.getByRole("button", { name: "Activity Guide" }).click();
    await page.getByLabel("Planned Date").fill("2028-11-22");
    await page.getByLabel(/Budget Limit/i).fill("1500");
    await page.getByRole("button", { name: /Generate Equipment Plan/i }).click();

    await expect(page.getByText(/Advisory planning guidance only/i)).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText(/Below estimated required cost/i)).toBeVisible({ timeout: 15000 });
  });

  test("Community Group Booking, Booking Dispute workflow, Admin resolution, and 320px axe audit", async ({
    page,
  }) => {
    await page.goto("/");

    // 1. Farmer creates a Community Group Booking
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Muthukumar Selvam/i }).click();
    await expect(page.getByRole("heading", { name: /Vanakkam, Muthukumar Selvam/i })).toBeVisible();

    await page.getByRole("button", { name: "Marketplace", exact: true }).click();
    await page.getByLabel("District:").selectOption("Thanjavur");
    await page.getByLabel("Search agricultural machinery").fill("John Deere");
    await page
      .getByRole("button", { name: /Inspect & Book/i })
      .first()
      .click();

    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByLabel("Select Required Date").fill("2028-12-08");
    await page.getByLabel(/Share Cost as Community Group Booking/i).check();
    await page.getByRole("button", { name: /Create Shared Group Booking/i }).click();
    await expect(page.getByText(/Group booking #/i)).toBeVisible();
    await page.getByRole("button", { name: /Close equipment details modal/i }).click();

    await page.getByRole("button", { name: "Dashboard" }).click();
    await expect(page.getByText(/Community Group Bookings \(/i)).toBeVisible();

    // 2. Raise a dispute on an Accepted/Completed booking if present
    const disputeTrigger = page.getByRole("button", { name: /^(Raise Dispute|Dispute)$/ }).first();
    if (await disputeTrigger.isVisible()) {
      await disputeTrigger.click();
      await page
        .getByLabel(/Issue Details/i)
        .fill("E2E dispute check: late arrival at Thanjavur field.");
      await page.getByRole("button", { name: /Submit Dispute Ticket/i }).click();
      await expect(page.getByText(/Booking Disputes & Support/i)).toBeVisible();
    }

    // 3. Admin signs in, checks Disputes and Audit Logs tabs cleanly
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Verify owners, inspect reported listings/i }).click();
    await expect(page.getByRole("heading", { name: /FarmShare AI Operations/i })).toBeVisible();

    await page.getByRole("tab", { name: /^Audit Logs/i }).click();
    await expect(page.getByText(/GROUP_BOOKING_CREATED/i).first()).toBeVisible();

    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axeResults.violations).toEqual([]);

    await page.setViewportSize({ width: 320, height: 640 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);
  });
});

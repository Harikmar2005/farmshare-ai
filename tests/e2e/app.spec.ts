import { test, expect } from "@playwright/test";

test.describe("FarmShare AI End-to-End Workflows", () => {
  test("Marketplace discovery, category filtering, pagination, and Low-Data mode", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: /Community agricultural machinery sharing across Tamil Nadu/i })
    ).toBeVisible();

    // All 8 categories + All Categories chip visible
    await expect(page.getByRole("button", { name: /Land Preparation/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Harvesting/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Small Farming Tools/i })).toBeVisible();

    // Pagination visible on full catalog (28 items / 12 per page = 3 pages)
    await expect(page.getByText(/Page 1 of 3/i)).toBeVisible();
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(page.getByText(/Page 2 of 3/i)).toBeVisible();

    // Filter by Harvesting category
    await page.getByRole("button", { name: /^Harvesting \(/i }).click();
    await expect(page.getByText(/Kubota DC-70G Track Combine Harvester/i)).toBeVisible();

    // Toggle Low-Data Mode
    const lowDataBtn = page.getByRole("button", { name: /Low-Data Mode/i });
    await lowDataBtn.click();
    await expect(page.getByText(/Low-Bandwidth Rural Mode Active/i)).toBeVisible();
  });

  test("Demo Farmer sign-in, equipment inspection, booking creation, and cancellation", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();

    // Select first demo farmer
    await page.getByRole("button", { name: /Muthukumar Selvam/i }).click();
    await expect(page.getByRole("heading", { name: /Vanakkam, Muthukumar Selvam/i })).toBeVisible();

    // Navigate back to Marketplace to book an equipment item across Tamil Nadu
    await page.getByRole("button", { name: "Marketplace", exact: true }).click();
    await page.getByLabel("District:").selectOption("All");
    await page.getByRole("button", { name: /Small Farming Tools/i }).click();
    await page.getByRole("button", { name: /Inspect & Book/i }).first().click();

    await expect(page.getByRole("dialog")).toBeVisible();
    // Pick a far-future date so it never collides with seeded dates
    await page.getByLabel("Select Required Date").fill("2027-08-22");
    await page.getByLabel("Field Location & Crop Notes").fill("E2E Playwright test booking");
    await page.getByRole("button", { name: /Send Booking Request/i }).click();

    await expect(page.getByText(/Simulated booking #/i)).toBeVisible();
    await page.getByRole("button", { name: /Close equipment details modal/i }).click();

    // Check Dashboard and cancel the newly created booking
    await page.getByRole("button", { name: "Dashboard" }).click();
    await expect(page.getByText(/2027-08-22/)).toBeVisible();
    await page
      .locator("div.py-3")
      .filter({ hasText: "2027-08-22" })
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect(page.getByText(/2027-08-22.*Cancelled/)).toBeVisible();
  });

  test("AI Equipment Matcher explainable scores and Tamil Farm Voice AI flow", async ({ page }) => {
    await page.goto("/");

    // AI Matcher flow
    await page.getByRole("button", { name: "AI Matcher" }).click();
    await page.getByLabel("Crop Type").selectOption("Paddy");
    await page.getByLabel("Farming Activity").selectOption("Harvesting");
    await page.getByRole("button", { name: /Find Best Equipment Matches/i }).click();

    await expect(page.getByText(/Match Score/i).first()).toBeVisible();
    await expect(page.getByLabel("Explainable match score breakdown").first()).toBeVisible();

    // Farm Voice AI flow (Tamil)
    await page.getByRole("button", { name: "Farm Voice AI" }).click();
    await page.getByRole("button", { name: "எனக்கு நெல் அறுவடைக்கு இயந்திரம் வேண்டும்" }).click();
    await expect(page.getByText(/முன்பதிவு படிகள்:/i)).toBeVisible();
  });

  test("Owner dashboard listing creation and Admin governance verification workflows", async ({
    page,
  }) => {
    await page.goto("/");

    // 1. Demo Equipment Owner sign-in & equipment listing form check
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: /Kaveri Delta Agro Rentals/i }).click();
    await expect(page.getByText(/Equipment Owner Portal/i)).toBeVisible();
    await expect(page.getByText(/Rental Earnings/i)).toBeVisible();

    await page.getByRole("button", { name: /Add New Equipment/i }).click();
    await page.getByLabel("Equipment Name").fill("E2E Seed Drill Planter");
    await page.getByLabel("Price per Hour (₹)").fill("420");
    await page.getByLabel("Price per Day (₹)").fill("2400");
    await page.getByLabel("Description").fill("E2E Playwright test multi-crop planter.");
    await page.getByRole("button", { name: /Publish Listing/i }).click();
    await expect(page.getByText(/E2E Seed Drill Planter/i)).toBeVisible();

    // Sign out owner and sign in as Demo Admin
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Verify owners, inspect reported listings/i }).click();

    await expect(page.getByRole("heading", { name: /FarmShare AI Operations/i })).toBeVisible();
    await expect(page.getByText(/Platform Governance Console/i)).toBeVisible();
    await expect(page.getByText(/Farmers/i).first()).toBeVisible();
  });
});

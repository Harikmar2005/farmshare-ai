import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("FarmShare AI End-to-End Workflows", () => {
  test("Marketplace discovery, category filtering, pagination, and Low-Data mode", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        name: /Community agricultural machinery sharing across Tamil Nadu/i,
      })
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

  test("Demo Farmer sign-in, equipment inspection, booking creation, and cancellation", async ({
    page,
  }) => {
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
    await page
      .getByRole("button", { name: /Inspect & Book/i })
      .first()
      .click();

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

  test("Full Farmer booking -> Owner Accept -> Owner Complete lifecycle", async ({ page }) => {
    await page.goto("/");

    // 1. Farmer creates booking for Kaveri Delta Agro Rentals (owner in Thanjavur)
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Muthukumar Selvam/i }).click();
    await expect(page.getByRole("heading", { name: /Vanakkam, Muthukumar Selvam/i })).toBeVisible();

    await page.getByRole("button", { name: "Marketplace", exact: true }).click();
    await page.getByLabel("District:").selectOption("Thanjavur");
    await page.getByLabel("Search agricultural machinery").fill("Swaraj 744");
    await expect(page.getByText(/Swaraj 744 XT 50HP Tractor/i)).toBeVisible();
    await page
      .getByRole("button", { name: /Inspect & Book/i })
      .first()
      .click();

    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByLabel("Select Required Date").fill("2028-09-14");
    await page.getByLabel("Field Location & Crop Notes").fill("Lifecycle E2E booking");
    await page.getByRole("button", { name: /Send Booking Request/i }).click();
    await expect(page.getByText(/Simulated booking #/i)).toBeVisible();
    await page.getByRole("button", { name: /Close equipment details modal/i }).click();

    // 2. Owner signs in, accepts booking, and completes it
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Kaveri Delta Agro Rentals/i }).click();
    await expect(page.getByText(/Equipment Owner Portal/i)).toBeVisible();

    const bookingRow = page.locator("div.py-3").filter({ hasText: "2028-09-14" });
    await expect(bookingRow).toBeVisible();
    await bookingRow.getByRole("button", { name: /Accept booking request/i }).click();

    await expect(bookingRow.getByRole("button", { name: /Mark Completed/i })).toBeVisible();
    await bookingRow.getByRole("button", { name: /Mark Completed/i }).click();
    await expect(bookingRow.getByText("Completed")).toBeVisible();
  });

  test("AI Equipment Matcher explainable scores and Tamil Farm Voice AI flow", async ({ page }) => {
    await page.goto("/");

    // AI Matcher flow
    await page.getByRole("button", { name: "AI Matcher" }).click();
    await page.getByLabel("Crop Type").selectOption("Paddy");
    await page.getByLabel("Farming Activity").selectOption("Harvesting");
    await page.getByRole("button", { name: /Find Best Equipment Matches/i }).click();

    await expect(page.getByText(/Match Score/i).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByLabel("Explainable match score breakdown").first()).toBeVisible({
      timeout: 15000,
    });

    // Farm Voice AI flow (Tamil)
    await page.getByRole("button", { name: "Farm Voice AI" }).click();
    await page.getByRole("button", { name: "எனக்கு நெல் அறுவடைக்கு இயந்திரம் வேண்டும்" }).click();
    await expect(page.getByText(/முன்பதிவு படிகள்:/i)).toBeVisible({ timeout: 15000 });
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

    // Sign out owner and sign in as Demo Admin and execute verification action
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Verify owners, inspect reported listings/i }).click();

    await expect(page.getByRole("heading", { name: /FarmShare AI Operations/i })).toBeVisible();
    await expect(page.getByText(/Platform Governance Console/i)).toBeVisible();
    await expect(page.getByText(/Farmers/i).first()).toBeVisible();

    const verifyButton = page.getByRole("button", { name: "Verify" }).first();
    if (await verifyButton.isVisible()) {
      await verifyButton.click();
      await expect(page.getByText(/Verification/i).first()).toBeVisible();
    }
  });

  test("Keyboard-only navigation, skip link, List view, modal focus trap, and Escape focus restore", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: /Inspect & Book/i }).first()).toBeVisible();

    // 1. First Tab reaches Skip to main content link; Enter moves focus to #main
    await page.keyboard.press("Tab");
    const skipFocused = await page.evaluate(() => document.activeElement?.textContent?.trim());
    expect(skipFocused).toBe("Skip to main content");

    await page.keyboard.press("Enter");
    const mainId = await page.evaluate(() => document.activeElement?.id);
    expect(mainId).toBe("main");

    // 2. Tab to "List view" button and activate it with Enter
    let reachedListView = false;
    for (let i = 0; i < 35; i++) {
      await page.keyboard.press("Tab");
      const text = await page.evaluate(() => document.activeElement?.textContent?.trim());
      if (text === "List view") {
        reachedListView = true;
        break;
      }
    }
    expect(reachedListView).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(
      page.getByRole("list", { name: "Agricultural equipment list view" })
    ).toBeVisible();

    // 3. Tab to the first "Inspect & Book" button and open EquipmentModal via Enter
    let reachedInspect = false;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const isInspect = await page.evaluate(() => {
        const el = document.activeElement;
        return Boolean(el?.tagName === "BUTTON" && el.textContent?.trim() === "Inspect & Book");
      });
      if (isInspect) {
        reachedInspect = true;
        await page.evaluate(() => {
          document.activeElement?.setAttribute("data-e2e-trigger", "true");
        });
        break;
      }
    }
    expect(reachedInspect).toBe(true);

    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByLabel("Select Required Date")).toBeVisible();

    // 4. Verify focus is trapped inside the dialog across Tab and Shift+Tab
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      const insideDialog = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('[role="dialog"]'))
      );
      expect(insideDialog).toBe(true);
    }

    await page.keyboard.press("Shift+Tab");
    const stillInsideShiftTab = await page.evaluate(() =>
      Boolean(document.activeElement?.closest('[role="dialog"]'))
    );
    expect(stillInsideShiftTab).toBe(true);

    // 5. Escape closes dialog and restores focus to the triggering "Inspect & Book" button
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    const restoredToTrigger = await page.evaluate(
      () => document.activeElement?.getAttribute("data-e2e-trigger") === "true"
    );
    expect(restoredToTrigger).toBe(true);
  });

  test("WCAG 2.1 AA Chromium accessibility audit across all views and dashboards", async ({
    page,
  }) => {
    const assertCleanAxe = async (label: string) => {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        results.violations,
        `Axe violations on ${label}: ${JSON.stringify(results.violations, null, 2)}`
      ).toEqual([]);
    };

    await page.goto("/");
    await expect(page.getByRole("button", { name: /Inspect & Book/i }).first()).toBeVisible();
    await assertCleanAxe("Marketplace");

    await page.getByRole("button", { name: "AI Matcher" }).click();
    await assertCleanAxe("AI Matcher");

    await page.getByRole("button", { name: "Activity Guide" }).click();
    await assertCleanAxe("Activity Guide");

    await page.getByRole("button", { name: "Farm Voice AI" }).click();
    await assertCleanAxe("Farm Voice AI");

    // Farmer Dashboard
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Muthukumar Selvam/i }).click();
    await expect(page.getByRole("heading", { name: /Vanakkam, Muthukumar Selvam/i })).toBeVisible();
    await assertCleanAxe("Farmer Dashboard");

    // Owner Dashboard
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Kaveri Delta Agro Rentals/i }).click();
    await expect(page.getByText(/Equipment Owner Portal/i)).toBeVisible();
    await assertCleanAxe("Owner Dashboard");

    // Admin Dashboard
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.getByRole("button", { name: /Verify owners, inspect reported listings/i }).click();
    await expect(page.getByRole("heading", { name: /FarmShare AI Operations/i })).toBeVisible();
    await assertCleanAxe("Admin Dashboard");

    // Verify 320px viewport has zero horizontal overflow and global EN/TA toggle updates <html lang>
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);

    await page.getByRole("button", { name: /Switch interface language to Tamil/i }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ta");
    await page.getByRole("button", { name: /Switch interface language to English/i }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

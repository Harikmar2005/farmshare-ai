// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MarketplaceView } from "../../src/components/MarketplaceView.tsx";
import { expectNoAxeViolations } from "./axeHelper.ts";
import { jsonResponse, requestUrl } from "./fetchHelper.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("MarketplaceView component and accessibility", () => {
  it("loads categories and equipment cards, supports category filtering, and passes axe checks", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = requestUrl(input);
      if (url.includes("/api/categories")) {
        return jsonResponse({
          categories: [
            {
              id: 1,
              slug: "harvesting",
              name: "Harvesting",
              tamil_name: "அறுவடை",
              description: "Harvesters",
              icon_key: "harvest",
              equipment_count: 4,
            },
          ],
        });
      }
      return jsonResponse({
        equipment: [
          {
            id: 1,
            owner_id: 2,
            category_id: 1,
            category_name: "Harvesting",
            category_slug: "harvesting",
            name: "Kubota DC-70G Combine Harvester",
            tamil_name: "குபோடா நெல் அறுவடை இயந்திரம்",
            description: "Track-mounted harvester ideal for waterlogged paddy fields.",
            image_url: "/src/assets/images/equip_combine_harvester_1796303239072.webp",
            image_kind: "photo",
            price_per_hour: 1850,
            price_per_day: 12500,
            village: "Mannargudi",
            town: "Mannargudi",
            district: "Thanjavur",
            latitude: 10.66,
            longitude: 79.45,
            condition: "Excellent",
            specifications: {},
            suitable_crops: ["Paddy"],
            suitable_activities: ["Harvesting"],
            is_available: true,
            status: "active",
            is_demo: true,
            owner_name: "Senthil",
            business_name: "Kaveri Agro",
            rating_avg: 4.9,
            total_reviews: 12,
            verification_status: "verified",
            distance_km: 12.4,
          },
        ],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
      });
    });

    const onSelectEquipment = vi.fn();
    const { container } = render(
      <MarketplaceView
        onSelectEquipment={onSelectEquipment}
        onNavigate={vi.fn()}
        onToggleLowBandwidth={vi.fn()}
      />
    );

    expect(await screen.findByText("Kubota DC-70G Combine Harvester")).toBeInTheDocument();
    expect(screen.getByText("How FarmShare AI Works")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss How It Works guide" }));
    expect(screen.queryByText("How FarmShare AI Works")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Harvesting (4)" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Harvesting (4)" })).toHaveAttribute(
        "aria-pressed",
        "true"
      )
    );

    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(
      screen.getByRole("list", { name: "Agricultural equipment list view" })
    ).toBeInTheDocument();
    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: "Inspect & Book" }));
    expect(onSelectEquipment).toHaveBeenCalledWith(1);
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActivityGuideView } from "../../src/components/ActivityGuideView.tsx";
import { expectNoAxeViolations } from "./axeHelper.ts";
import { jsonResponse } from "./fetchHelper.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ActivityGuideView planner and accessibility", () => {
  it("generates an agronomy mechanization sequence, handles booking click, and passes axe", async () => {
    vi.spyOn(globalThis, "fetch").mockReturnValue(
      jsonResponse({
        ai_mode: "fallback",
        advisory_note: "Sequence primary tillage before wet puddling in Thanjavur.",
        estimated_required_budget: 4500,
        estimated_full_budget: 6200,
        sequence: [
          {
            stage: 1,
            equipment_type: "50HP Tractor + Rotavator",
            requirement: "Required",
            purpose: "Break soil clods and level field uniformly.",
            estimated_hours: 4,
            estimated_cost: 3000,
            matching_listings: [
              {
                id: 1,
                name: "Swaraj 744 XT 50HP Tractor + Rotavator",
                district: "Thanjavur",
                distance_km: 8.2,
                price_per_hour: 750,
              },
            ],
          },
        ],
      })
    );

    const onSelectEquipment = vi.fn();
    const { container } = render(
      <ActivityGuideView defaultDistrict="Thanjavur" onSelectEquipment={onSelectEquipment} />
    );

    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: /Generate Equipment Plan/i }));

    await waitFor(() =>
      expect(screen.getByText(/Sequence primary tillage before wet puddling/i)).toBeInTheDocument()
    );
    expect(screen.getByText("₹4,500")).toBeInTheDocument();
    expect(screen.getByText("Swaraj 744 XT 50HP Tractor + Rotavator")).toBeInTheDocument();

    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: /^Book$/i }));
    expect(onSelectEquipment).toHaveBeenCalledWith(1);
  });

  it("renders an accessible alert when the activity planner request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockReturnValue(
      jsonResponse({ error: "Planner unavailable" }, false, 503)
    );

    render(<ActivityGuideView onSelectEquipment={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Generate Equipment Plan/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Planner unavailable");
  });
});

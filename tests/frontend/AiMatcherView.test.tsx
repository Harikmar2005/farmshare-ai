// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AiMatcherView } from "../../src/components/AiMatcherView.tsx";
import { expectNoAxeViolations } from "./axeHelper.ts";
import { jsonResponse } from "./fetchHelper.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AiMatcherView explainable scoring and error handling", () => {
  it("submits form and displays 7-factor score breakdown", async () => {
    vi.spyOn(globalThis, "fetch").mockReturnValue(
      jsonResponse({
        ai_mode: "fallback",
        summary: "Top 1 database-verified equipment match near Thanjavur.",
        recommendations: [
          {
            equipment_id: 1,
            name: "Swaraj 744 XT 50HP Tractor + Rotavator",
            tamil_name: "ஸ்வராஜ் 50HP டிராக்டர் & ரோட்டாவேட்டர்",
            category_name: "Land Preparation",
            image_url: "/src/assets/images/equip_tractor_rotavator_1796303237658.webp",
            image_kind: "photo",
            district: "Thanjavur",
            town: "Thanjavur",
            owner_business: "Kaveri Delta Agro Rentals",
            rating_avg: 4.9,
            condition: "Excellent",
            price_per_hour: 750,
            price_per_day: 4800,
            estimated_cost: 3750,
            estimated_duration_label: "5 hours",
            distance_km: 10.4,
            available: true,
            match_score: 94,
            score_breakdown: {
              activity: 24,
              crop: 20,
              specs_fit: 15,
              distance: 15,
              availability: 10,
              budget: 6,
              condition_rating: 4,
            },
            reason: "Well suited for 3 acres wet paddy preparation near Thanjavur.",
            is_demo: true,
          },
        ],
      })
    );

    const onSelectEquipment = vi.fn();
    const { container } = render(<AiMatcherView onSelectEquipment={onSelectEquipment} />);

    fireEvent.click(screen.getByRole("button", { name: /Find Best Equipment Matches/i }));

    await waitFor(() => expect(screen.getByText("94%")).toBeInTheDocument());
    expect(screen.getByLabelText("Explainable match score breakdown")).toBeInTheDocument();
    expect(screen.getByText("24/25")).toBeInTheDocument();
    expect(screen.getByText("20/20")).toBeInTheDocument();
    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: /Book Now/i }));
    expect(onSelectEquipment).toHaveBeenCalledWith(1);
  });

  it("displays an accessible alert when the AI service fails", async () => {
    vi.spyOn(globalThis, "fetch").mockReturnValue(
      jsonResponse({ error: "AI service temporarily busy" }, false, 503)
    );

    render(<AiMatcherView onSelectEquipment={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Find Best Equipment Matches/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("AI service temporarily busy");
  });
});

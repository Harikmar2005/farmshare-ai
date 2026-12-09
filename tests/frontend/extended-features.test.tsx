// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { calculateRentalCostBreakdown } from "../../shared/costEstimator.ts";
import { AiMatcherResults } from "../../src/components/ai/AiMatcherResults.tsx";
import { FarmerGroupBookingsSection } from "../../src/components/dashboard/farmer/FarmerGroupBookingsSection.tsx";
import { CostEstimatorPanel } from "../../src/components/equipment/CostEstimatorPanel.tsx";
import { WeatherContextBanner } from "../../src/components/equipment/WeatherContextBanner.tsx";
import type { EquipmentAlternative, EquipmentItem, GroupBookingRecord } from "../../src/types.ts";
import { expectNoAxeViolations } from "./axeHelper.ts";
import { jsonResponse } from "./fetchHelper.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const sampleEquipment: EquipmentItem = {
  id: 3,
  owner_id: 2,
  category_id: 1,
  category_name: "Land Preparation",
  category_slug: "land-preparation",
  name: "John Deere 5050D Tractor",
  tamil_name: "ஜான் டீர் டிராக்டர்",
  description: "50 HP tractor",
  image_url: "/src/assets/images/equip_tractor_rotavator_1796303237658.webp",
  image_kind: "photo",
  price_per_hour: 600,
  price_per_day: 3600,
  village: "Vallam",
  town: "Thanjavur",
  district: "Thanjavur",
  latitude: 10.72,
  longitude: 79.08,
  condition: "Excellent",
  specifications: {},
  suitable_crops: ["Paddy"],
  suitable_activities: ["Ploughing"],
  is_available: true,
  status: "active",
  is_demo: true,
  owner_name: "Kaveri Rentals",
  business_name: "Kaveri Rentals",
  rating_avg: 4.8,
  total_reviews: 5,
  verification_status: "verified",
  distance_km: 6,
};

const sampleAlternatives: EquipmentAlternative[] = [
  {
    id: 4,
    name: "Swaraj 744 XT",
    tamil_name: "ஸ்வராஜ் டிராக்டர்",
    category_id: 1,
    category_name: "Land Preparation",
    district: "Thanjavur",
    town: "Orathanadu",
    village: "Orathanadu",
    condition: "Good",
    business_name: "Kaveri Rentals",
    rating_avg: 4.7,
    price_per_hour: 520,
    price_per_day: 3100,
    image_url: "/src/assets/images/equip_tractor_rotavator_1796303237658.webp",
    distance_km: 4.2,
    next_available_date: "2028-06-21",
  },
];

describe("Extended features UI components & accessibility", () => {
  it("renders CostEstimatorPanel toggles and side-by-side machine comparison cleanly", async () => {
    const onOperator = vi.fn();
    const onFuel = vi.fn();
    const onFee = vi.fn();

    const breakdown = calculateRentalCostBreakdown({
      name: sampleEquipment.name,
      category_slug: sampleEquipment.category_slug,
      price_per_hour: sampleEquipment.price_per_hour,
      price_per_day: sampleEquipment.price_per_day,
      duration_type: "days",
      duration_value: 1,
      fulfillment: "Pickup",
      distance_km: 6,
    });

    const { container } = render(
      <CostEstimatorPanel
        equipment={sampleEquipment}
        breakdown={breakdown}
        durationType="days"
        durationValue={1}
        fulfillment="Pickup"
        includeOperator={false}
        onIncludeOperatorChange={onOperator}
        includeFuel={false}
        onIncludeFuelChange={onFuel}
        disclosedFee={0}
        onDisclosedFeeChange={onFee}
        alternatives={sampleAlternatives}
      />
    );

    expect(screen.getByText(/Daily-rate discount saves/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Customize & compare/i }));

    fireEvent.click(screen.getByLabelText(/Include skilled operator estimate/i));
    expect(onOperator).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByLabelText(/Include diesel fuel estimate/i));
    expect(onFuel).toHaveBeenCalledWith(true);

    fireEvent.change(screen.getByLabelText(/Compare side-by-side/i), {
      target: { value: "4" },
    });
    expect(screen.getByText("Swaraj 744 XT")).toBeInTheDocument();

    await expectNoAxeViolations(container);
  });

  it("renders WeatherContextBanner graceful unavailable advisory and passes axe checks", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(() =>
      jsonResponse({
        available: false,
        district: "Thanjavur",
        date: "2028-09-01",
        summary: "Live forecast unavailable — booking remains unaffected.",
        condition_label: "Forecast unavailable",
        precipitation_probability_pct: null,
        precipitation_mm: null,
        temp_min_c: null,
        temp_max_c: null,
        wind_max_kmh: null,
        warnings: [],
        advisory_note: "Weather context is informational only.",
        source: "unavailable",
      })
    );

    const { container } = render(<WeatherContextBanner district="Thanjavur" date="2028-09-01" />);
    expect(
      await screen.findByText(/Live forecast unavailable — booking remains unaffected/i)
    ).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it("renders AiMatcherResults confidence badge, missing info notes, and FarmerGroupBookingsSection", async () => {
    const onRespond = vi.fn().mockResolvedValue(undefined);
    const onCancelGroup = vi.fn().mockResolvedValue(undefined);

    const groupSample: GroupBookingRecord = {
      id: 11,
      equipment_id: 3,
      equipment_name: "John Deere 5050D Tractor",
      organizer_farmer_id: 2,
      organizer_name: "Selvi",
      owner_id: 4,
      owner_name: "Kaveri Rentals",
      owner_business: "Kaveri Rentals",
      district: "Thanjavur",
      town: "Vallam",
      booking_date: "2028-09-20",
      duration_type: "days",
      duration_value: 1,
      estimated_total: 3600,
      fulfillment: "Pickup",
      delivery_village: null,
      intended_use: "Land preparation",
      min_participants: 2,
      notes: "",
      status: "Open",
      accepted_count: 1,
      total_contributed_inr: 1800,
      created_at: "2028-09-10T10:00:00.000Z",
      participants: [
        {
          id: 1,
          group_booking_id: 11,
          farmer_id: 2,
          farmer_name: "Selvi",
          allocated_share_inr: 1800,
          contribution_inr: 1800,
          status: "Accepted",
          responded_at: "2028-09-10T10:05:00.000Z",
        },
        {
          id: 2,
          group_booking_id: 11,
          farmer_id: 1,
          farmer_name: "Muthu",
          allocated_share_inr: 1800,
          contribution_inr: 0,
          status: "Invited",
          responded_at: null,
        },
      ],
    };

    const { container } = render(
      <div>
        <AiMatcherResults
          loading={false}
          lowBandwidth={false}
          onSelectEquipment={vi.fn()}
          result={{
            ai_mode: "fallback",
            summary: "Top verified equipment matches",
            confidence_level: "medium",
            confidence_reason: "Add budget for stricter ranking.",
            missing_info_warnings: ["Max budget not provided"],
            cost_comparison: [
              {
                equipment_id: 3,
                name: "Tractor A",
                base_rental_inr: 1800,
                total_estimated_inr: 1800,
              },
              {
                equipment_id: 4,
                name: "Tractor B",
                base_rental_inr: 2200,
                total_estimated_inr: 2200,
              },
            ],
            recommendations: [],
          }}
        />
        <FarmerGroupBookingsSection
          currentUserId={1}
          groupBookings={[groupSample]}
          onRespond={onRespond}
          onCancelGroup={onCancelGroup}
        />
      </div>
    );

    expect(screen.getByText(/medium confidence/i)).toBeInTheDocument();
    expect(screen.getByText(/Max budget not provided/i)).toBeInTheDocument();
    expect(screen.getByText(/Community Group Bookings \(1\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept Share" }));
    expect(onRespond).toHaveBeenCalledWith(11, "Accepted");

    await expectNoAxeViolations(container);
  });
});

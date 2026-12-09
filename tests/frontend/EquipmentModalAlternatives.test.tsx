// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EquipmentModal } from "../../src/components/EquipmentModal.tsx";
import type { UserAccount } from "../../src/types.ts";
import { expectNoAxeViolations } from "./axeHelper.ts";
import { jsonResponse, requestUrl } from "./fetchHelper.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const demoFarmer: UserAccount = {
  id: 1,
  full_name: "Muthukumar Selvam",
  email: "muthu@farmshare.in",
  phone: "9842111001",
  role: "farmer",
  language_pref: "ta",
  is_demo: 1,
  is_active: 1,
  profile: null,
};

describe("EquipmentModal booking alternatives and 409 conflicts", () => {
  it("shows bilingual Similar equipment nearby panel with aria-live on unavailable date and 409 conflict", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = requestUrl(input);
      if (url.includes("/alternatives")) {
        return jsonResponse({
          equipment_id: 3,
          date: "2028-06-15",
          alternatives: [
            {
              id: 8,
              name: "Swaraj 744 XT 50HP Tractor",
              tamil_name: "ஸ்வராஜ் 744 டிராக்டர்",
              category_id: 1,
              category_name: "Land Preparation",
              district: "Thanjavur",
              town: "Orathanadu",
              village: "Orathanadu",
              price_per_hour: 550,
              price_per_day: 3200,
              condition: "Good",
              distance_km: 12.4,
              next_available_date: "2028-06-15",
              image_url: "/src/assets/images/equip_tractor_rotavator_1796303237658.webp",
              business_name: "Delta Agro",
              rating_avg: 4.7,
            },
          ],
        });
      }
      if (url.startsWith("/api/equipment/")) {
        return jsonResponse({
          equipment: {
            id: 3,
            owner_id: 2,
            category_id: 1,
            category_name: "Land Preparation",
            category_slug: "land-preparation",
            name: "John Deere 5050D Tractor",
            tamil_name: "ஜான் டீர் டிராக்டர்",
            description: "50 HP tractor with 7-feet rotavator attachment.",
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
            specifications: { Engine: "50 HP" },
            suitable_crops: ["Paddy", "Sugarcane"],
            suitable_activities: ["Puddling"],
            is_available: true,
            status: "active",
            is_demo: true,
            owner_name: "Kaveri Rentals",
            business_name: "Kaveri Rentals",
            rating_avg: 4.8,
            total_reviews: 5,
            verification_status: "verified",
          },
          blocked_dates: [{ blocked_date: "2028-06-15", reason: "Owner service" }],
          booked_dates: [],
          reviews: [],
        });
      }
      if (url === "/api/bookings" && init?.method === "POST") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: "Date 2028-06-22 already has an active pending booking.",
              code: "BOOKING_CONFLICT",
              alternatives: [
                {
                  id: 9,
                  name: "Mahindra 575 DI Tractor",
                  tamil_name: "மஹிந்திரா 575 டிராக்டர்",
                  category_id: 1,
                  category_name: "Land Preparation",
                  district: "Thanjavur",
                  town: "Pattukkottai",
                  village: "Pattukkottai",
                  price_per_hour: 520,
                  price_per_day: 3100,
                  condition: "Excellent",
                  distance_km: 18.1,
                  next_available_date: "2028-06-22",
                  image_url: "/src/assets/images/equip_tractor_rotavator_1796303237658.webp",
                  business_name: "Cauvery Fleet",
                  rating_avg: 4.9,
                },
              ],
            }),
            { status: 409, headers: { "Content-Type": "application/json" } }
          )
        );
      }
      return jsonResponse({ ok: true });
    });

    const onSelectEquipment = vi.fn();
    const { container } = render(
      <EquipmentModal
        equipmentId={3}
        user={demoFarmer}
        onClose={vi.fn()}
        onOpenAuth={vi.fn()}
        onSelectEquipment={onSelectEquipment}
        onBookingCreated={vi.fn()}
      />
    );

    expect(await screen.findByText("John Deere 5050D Tractor")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Select Required Date/i), {
      target: { value: "2028-06-15" },
    });

    expect(await screen.findByText("Swaraj 744 XT 50HP Tractor")).toBeInTheDocument();
    const region = screen
      .getByRole("heading", { name: /Similar equipment nearby/i })
      .closest("section");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText(/12.4 km · Good/i)).toBeInTheDocument();

    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: /Swaraj 744 XT 50HP Tractor/i }));
    expect(onSelectEquipment).toHaveBeenCalledWith(8);

    fireEvent.change(screen.getByLabelText(/Select Required Date/i), {
      target: { value: "2028-06-22" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Booking Request" }));

    expect(await screen.findByText("Mahindra 575 DI Tractor")).toBeInTheDocument();
    expect(screen.getByText(/18.1 km · Excellent/i)).toBeInTheDocument();
  });
});

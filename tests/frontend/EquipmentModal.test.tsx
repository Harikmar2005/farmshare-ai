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

describe("EquipmentModal component and accessibility", () => {
  it("loads equipment details, prevents double-booked date, submits booking, and passes axe checks", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = requestUrl(input);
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
          blocked_dates: [{ blocked_date: "2028-06-15", reason: "Scheduled service" }],
          booked_dates: [],
          reviews: [],
        });
      }
      if (url === "/api/bookings" && init?.method === "POST") {
        return jsonResponse({ id: 404, total_price: 2400 });
      }
      return jsonResponse({ ok: true });
    });

    const onClose = vi.fn();
    const onBookingCreated = vi.fn();

    const { container } = render(
      <EquipmentModal
        equipmentId={3}
        user={demoFarmer}
        onClose={onClose}
        onOpenAuth={vi.fn()}
        onBookingCreated={onBookingCreated}
      />
    );

    expect(await screen.findByText("John Deere 5050D Tractor")).toBeInTheDocument();

    // Selecting blocked date shows alert and disables submit
    fireEvent.change(screen.getByLabelText(/Select Required Date/i), {
      target: { value: "2028-06-15" },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /already has an active reservation/i
    );
    expect(screen.getByRole("button", { name: "Send Booking Request" })).toBeDisabled();

    // Selecting open date enables booking submission
    fireEvent.change(screen.getByLabelText(/Select Required Date/i), {
      target: { value: "2028-06-20" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Booking Request" }));

    expect(await screen.findByText(/Simulated booking #404/i)).toBeInTheDocument();
    expect(onBookingCreated).toHaveBeenCalled();

    await expectNoAxeViolations(container);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("supports Pickup/Delivery radio group, conditional delivery village field, and intended use dropdown", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = requestUrl(input);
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
          blocked_dates: [],
          booked_dates: [],
          reviews: [],
        });
      }
      if (url === "/api/bookings" && init?.method === "POST") {
        return jsonResponse({ id: 505, total_price: 2400 });
      }
      return jsonResponse({ ok: true });
    });

    const { container } = render(
      <EquipmentModal
        equipmentId={3}
        user={demoFarmer}
        onClose={vi.fn()}
        onOpenAuth={vi.fn()}
        onBookingCreated={vi.fn()}
      />
    );

    expect(await screen.findByText("John Deere 5050D Tractor")).toBeInTheDocument();

    // Pickup is default; delivery village input is hidden
    expect(screen.queryByLabelText(/Delivery Village/i)).not.toBeInTheDocument();

    // Switch to Delivery -> Delivery Village input appears
    fireEvent.click(screen.getByLabelText(/Delivery/i));
    const villageInput = screen.getByLabelText(/Delivery Village/i);
    expect(villageInput).toBeInTheDocument();
    fireEvent.change(villageInput, { target: { value: "Orathanadu" } });

    fireEvent.change(screen.getByLabelText(/Intended Use/i), {
      target: { value: "Sowing" },
    });

    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: "Send Booking Request" }));
    expect(await screen.findByText(/Simulated booking #505/i)).toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(
      ([u, i]) => requestUrl(u) === "/api/bookings" && i?.method === "POST"
    );
    expect(postCall).toBeDefined();
    const rawBody = postCall?.[1]?.body;
    const sentBody = JSON.parse(typeof rawBody === "string" ? rawBody : "{}") as {
      fulfillment: string;
      delivery_village: string;
      intended_use: string;
    };
    expect(sentBody.fulfillment).toBe("Delivery");
    expect(sentBody.delivery_village).toBe("Orathanadu");
    expect(sentBody.intended_use).toBe("Sowing");
  });
});

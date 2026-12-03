// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { EquipmentModal } from "../../src/components/EquipmentModal.tsx";
import type { UserAccount } from "../../src/types.ts";
import { expectNoAxeViolations } from "./axeHelper.ts";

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
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.startsWith("/api/equipment/")) {
        return {
          ok: true,
          json: async () => ({
            equipment: {
              id: 3,
              owner_id: 2,
              category_id: 1,
              category_name: "Land Preparation",
              category_slug: "land-preparation",
              name: "John Deere 5050D Tractor",
              tamil_name: "ஜான் டீர் டிராக்டர்",
              description: "50 HP tractor with 7-feet rotavator attachment.",
              image_url: "/src/assets/images/equip_tractor_rotavator_1796303237658.jpg",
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
          }),
        } as Response;
      }
      if (url === "/api/bookings" && init?.method === "POST") {
        return { ok: true, json: async () => ({ id: 404, total_price: 2400 }) } as Response;
      }
      return { ok: true, json: async () => ({ ok: true }) } as Response;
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
    fireEvent.change(screen.getByLabelText("Select Required Date"), {
      target: { value: "2028-06-15" },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/already has an active reservation/i);
    expect(screen.getByRole("button", { name: "Send Booking Request" })).toBeDisabled();

    // Selecting open date enables booking submission
    fireEvent.change(screen.getByLabelText("Select Required Date"), {
      target: { value: "2028-06-20" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Booking Request" }));

    expect(await screen.findByText(/Simulated booking #404/i)).toBeInTheDocument();
    expect(onBookingCreated).toHaveBeenCalled();

    await expectNoAxeViolations(container);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { FarmerDashboard } from "../../src/components/dashboard/FarmerDashboard.tsx";
import type { UserAccount } from "../../src/types.ts";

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
  profile: {
    id: 1,
    user_id: 1,
    village: "Orathanadu",
    town: "Orathanadu",
    district: "Thanjavur",
    latitude: 10.63,
    longitude: 79.25,
    farm_size_acres: 4.5,
    primary_crops: "Paddy",
    soil_type: "Alluvial",
    irrigation_source: "Canal",
  },
};

describe("FarmerDashboard component", () => {
  it("loads nearby machinery, renders upcoming and completed bookings, and submits review", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/api/bookings") && (!init?.method || init.method === "GET")) {
        return {
          ok: true,
          json: async () => ({
            bookings: [
              {
                id: 101,
                equipment_id: 1,
                equipment_name: "Kubota Harvester",
                booking_date: "2028-04-10",
                duration_type: "days",
                duration_value: 1,
                total_price: 5000,
                status: "Pending",
              },
              {
                id: 102,
                equipment_id: 2,
                equipment_name: "Mahindra 475 DI",
                booking_date: "2026-01-12",
                duration_type: "hours",
                duration_value: 4,
                total_price: 2200,
                status: "Completed",
                has_review: 0,
              },
            ],
          }),
        } as Response;
      }
      if (url.includes("/api/equipment")) {
        return {
          ok: true,
          json: async () => ({
            equipment: [
              {
                id: 5,
                name: "7HP Mini Rotary Tiller",
                category_name: "Land Preparation",
                distance_km: 6.4,
                price_per_hour: 320,
                price_per_day: 1600,
              },
            ],
          }),
        } as Response;
      }
      if (url.includes("/api/reviews")) {
        return { ok: true, json: async () => ({ ok: true }) } as Response;
      }
      return { ok: true, json: async () => ({ ok: true }) } as Response;
    });

    const onSelectEquipment = vi.fn();
    render(
      <FarmerDashboard
        user={demoFarmer}
        onSelectEquipment={onSelectEquipment}
        onNavigate={vi.fn()}
        refreshSignal={0}
        onUserUpdated={vi.fn()}
      />
    );

    expect(await screen.findByText(/Vanakkam, Muthukumar Selvam/i)).toBeInTheDocument();
    expect(await screen.findByText("7HP Mini Rotary Tiller")).toBeInTheDocument();
    expect(screen.getByText("Upcoming Bookings (1)")).toBeInTheDocument();
    expect(screen.getByText("Booking History & Reviews (1)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Book Equipment" }));
    expect(onSelectEquipment).toHaveBeenCalledWith(5);

    fireEvent.click(screen.getByRole("button", { name: "Rate & Review" }));
    fireEvent.change(screen.getByLabelText("Review Comment"), {
      target: { value: "Prompt delivery and fuel-efficient." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit Review" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/reviews",
        expect.objectContaining({ method: "POST" })
      )
    );
  });
});

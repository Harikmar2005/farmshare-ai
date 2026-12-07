// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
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

    // 1. Selecting blocked date loads alternatives in aria-live panel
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

    // Clicking alternative invokes onSelectEquipment
    fireEvent.click(screen.getByRole("button", { name: /Swaraj 744 XT 50HP Tractor/i }));
    expect(onSelectEquipment).toHaveBeenCalledWith(8);

    // 2. Submitting on open date that hits server 409 conflict displays 409 alternatives
    fireEvent.change(screen.getByLabelText(/Select Required Date/i), {
      target: { value: "2028-06-22" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Booking Request" }));

    expect(await screen.findByText("Mahindra 575 DI Tractor")).toBeInTheDocument();
    expect(screen.getByText(/18.1 km · Excellent/i)).toBeInTheDocument();
  });
});

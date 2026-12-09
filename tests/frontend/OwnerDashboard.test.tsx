// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OwnerDashboard } from "../../src/components/dashboard/OwnerDashboard.tsx";
import type { UserAccount } from "../../src/types.ts";
import { expectNoAxeViolations } from "./axeHelper.ts";
import { jsonResponse, requestUrl } from "./fetchHelper.ts";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="mock-chart-container">{children}</div>
  ),
  BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Bar: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
  CartesianGrid: () => <div />,
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const demoOwner: UserAccount = {
  id: 10,
  full_name: "Kaveri Delta Agro Rentals",
  email: "owner@farmshare.in",
  phone: "9842122001",
  role: "owner",
  language_pref: "ta",
  is_demo: 1,
  is_active: 1,
  profile: null,
};

describe("OwnerDashboard component", () => {
  it("renders KPIs, booking decisions, and publishes new equipment listing", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = requestUrl(input);
      if (url.includes("/api/owner/overview")) {
        return jsonResponse({
          stats: {
            total_equipment: 4,
            active_listings: 3,
            pending_requests: 1,
            confirmed_bookings: 2,
            total_earnings: 18500,
          },
          listings: [
            {
              id: 11,
              name: "Mahindra 575 Tractor",
              category_name: "Land Preparation",
              district: "Thanjavur",
              price_per_hour: 650,
              price_per_day: 3900,
              is_available: 1,
            },
          ],
          bookings: [
            {
              id: 50,
              equipment_name: "Mahindra 575 Tractor",
              farmer_name: "Muthukumar Selvam",
              booking_date: "2028-05-05",
              duration_type: "days",
              duration_value: 1,
              total_price: 3900,
              status: "Pending",
            },
          ],
          monthly_series: [{ month: "Jan", rentals: 4, revenue: 18500 }],
        });
      }
      if (url.includes("/api/categories")) {
        return jsonResponse({
          categories: [{ id: 1, name: "Land Preparation", slug: "land-preparation" }],
        });
      }
      if (url === "/api/equipment" && init?.method === "POST") {
        return jsonResponse({ id: 99 });
      }
      return jsonResponse({ ok: true });
    });

    const { container } = render(<OwnerDashboard user={demoOwner} refreshSignal={0} />);

    expect(await screen.findByText("Kaveri Delta Agro Rentals")).toBeInTheDocument();
    expect(screen.getByText("₹18,500")).toBeInTheDocument();
    expect(screen.getByText("Your Machinery Fleet (1)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /View data table/i }));
    expect(
      screen.getByRole("table", { name: /Monthly rental counts and revenue/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Jan" })).toBeInTheDocument();
    await expectNoAxeViolations(container);

    // Accept pending booking
    fireEvent.click(screen.getByRole("button", { name: /Accept booking request/i }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/bookings/50/status",
        expect.objectContaining({ method: "PATCH" })
      )
    );

    // Open Add New Equipment form and publish listing
    fireEvent.click(screen.getByRole("button", { name: /Add New Equipment/i }));
    fireEvent.change(screen.getByLabelText("Equipment Name"), {
      target: { value: "Sonalika 42 DI Tractor" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Heavy-duty tractor with rotavator and trailer hitch." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Publish Listing/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/equipment",
        expect.objectContaining({ method: "POST" })
      )
    );
  });
});

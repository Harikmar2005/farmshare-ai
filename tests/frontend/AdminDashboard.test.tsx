// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AdminDashboard } from "../../src/components/dashboard/AdminDashboard.tsx";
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

const demoAdmin: UserAccount = {
  id: 99,
  full_name: "Anand Kumar (Admin)",
  email: "admin@farmshare.in",
  phone: "9840000001",
  role: "admin",
  language_pref: "en",
  is_demo: 1,
  is_active: 1,
  profile: null,
};

describe("AdminDashboard component", () => {
  it("displays platform KPIs, governance tabs, and executes owner verification", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = requestUrl(input);
      if (url.includes("/api/admin/overview")) {
        return jsonResponse({
          stats: {
            total_farmers: 12,
            total_owners: 6,
            total_equipment: 28,
            total_bookings: 14,
            pending_verifications: 1,
            open_reports: 1,
          },
          verifications: [
            {
              owner_user_id: 21,
              full_name: "Senthil Nathan",
              business_name: "Kaveri Implements",
              district: "Trichy",
              document_ref: "TN-AGRO-2026-01",
              notes: "RC verified",
              status: "pending",
            },
          ],
          reports: [
            {
              id: 7,
              equipment_name: "Drone Sprayer X1",
              district: "Erode",
              reporter_name: "Muthu",
              reason: "Pricing mismatch",
              details: "Charged extra battery fee",
              status: "open",
            },
          ],
          equipment: [],
          users: [],
          bookings: [
            {
              id: 88,
              equipment_id: 1,
              farmer_id: 2,
              owner_id: 3,
              booking_date: "2028-06-01",
              duration_type: "days",
              duration_value: 1,
              total_price: 3200,
              fulfillment: "Delivery",
              delivery_village: "Pattukkottai",
              intended_use: "Harvesting",
              notes: "",
              status: "Accepted",
              is_simulated: 1,
              created_at: "2026-12-01",
              equipment_name: "Kubota Harvester",
              farmer_name: "Muthu",
              owner_name: "Senthil",
            },
          ],
          category_breakdown: [{ name: "Harvesting", count: 4 }],
        });
      }
      return jsonResponse({ ok: true });
    });

    const { container } = render(<AdminDashboard user={demoAdmin} refreshSignal={0} />);

    expect(await screen.findByText("FarmShare AI Operations")).toBeInTheDocument();
    expect(screen.getByText("Kaveri Implements")).toBeInTheDocument();
    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/verifications/21",
        expect.objectContaining({ method: "PATCH" })
      )
    );

    fireEvent.click(screen.getByRole("tab", { name: /Reported Listings/i }));
    expect(await screen.findByText(/Drone Sprayer X1/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Bookings/i }));
    expect(await screen.findByText("Delivery (Pattukkottai)")).toBeInTheDocument();
    expect(screen.getByText("Harvesting")).toBeInTheDocument();
  });
});

import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { apiFetch } from "../../lib/api.ts";
import type { BookingRecord, UserAccount } from "../../types.ts";
import { StatCard } from "./StatCard.tsx";
import { BookingTable } from "./BookingTable.tsx";

/** Props for the platform governance and moderation admin console. */
export interface AdminDashboardProps {
  /** Authenticated administrator user account. */
  user: UserAccount;
  /** Counter incremented on external booking changes to refresh metrics. */
  refreshSignal: number;
}

export function AdminDashboard({ user, refreshSignal }: AdminDashboardProps) {
  const [tab, setTab] = useState<"verifications" | "reports" | "equipment" | "users" | "bookings">(
    "verifications"
  );
  const [showChartTable, setShowChartTable] = useState(false);
  const [overview, setOverview] = useState<{
    stats: {
      total_farmers: number;
      total_owners: number;
      total_equipment: number;
      total_bookings: number;
      pending_verifications: number;
      open_reports: number;
    };
    users: Array<{
      id: number;
      full_name: string;
      email: string;
      role: string;
      is_demo: number;
      is_active: number;
    }>;
    verifications: Array<{
      owner_user_id: number;
      full_name: string;
      business_name: string;
      district: string;
      document_ref: string;
      notes: string;
      status: string;
    }>;
    reports: Array<{
      id: number;
      equipment_name: string;
      district: string;
      reporter_name: string;
      reason: string;
      details: string;
      status: string;
    }>;
    equipment: Array<{
      id: number;
      name: string;
      category_name: string;
      owner_name: string;
      district: string;
      price_per_hour: number;
      status: string;
    }>;
    bookings: BookingRecord[];
    category_breakdown: Array<{ name: string; count: number }>;
  } | null>(null);

  const [adminError, setAdminError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<typeof overview>("/api/admin/overview")
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch((err) => {
        if (active) {
          setAdminError(err instanceof Error ? err.message : "Failed to load admin overview.");
        }
      });
    return () => {
      active = false;
    };
  }, [refreshSignal, reloadTick]);

  const loadAdmin = () => setReloadTick((t) => t + 1);

  const handleVerifyOwner = async (ownerUserId: number, decision: "approved" | "rejected") => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/verifications/${ownerUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      void loadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to update verification.");
    }
  };

  const handleResolveReport = async (id: number, status: string, flagEquipment: boolean) => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/reports/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, flagEquipment }),
      });
      void loadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to resolve report.");
    }
  };

  const handleToggleUser = async (id: number, currentActive: number) => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/users/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !currentActive }),
      });
      void loadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to update user status.");
    }
  };

  const handleEquipStatus = async (id: number, status: string) => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/equipment/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      void loadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to update equipment status.");
    }
  };

  if (!overview) {
    return (
      <div className="max-w-7xl mx-auto p-8 text-sm text-slate-600">
        {adminError ? (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs"
          >
            {adminError}
          </div>
        ) : (
          "Loading admin console..."
        )}
      </div>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <p className="text-xs font-medium text-[#15803D]">
          Platform Governance Console {user.is_demo ? "· Demo Admin" : ""}
        </p>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">FarmShare AI Operations</h1>
      </div>

      {adminError && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs"
        >
          {adminError}
        </div>
      )}

      {/* 6 Admin KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard label="Farmers" value={overview.stats.total_farmers} />
        <StatCard label="Owners" value={overview.stats.total_owners} />
        <StatCard
          label="Listings"
          value={overview.stats.total_equipment}
          valueClassName="text-[#15803D]"
        />
        <StatCard label="Bookings" value={overview.stats.total_bookings} />
        <StatCard
          label="Pending Verifications"
          value={overview.stats.pending_verifications}
          valueClassName="text-amber-700"
        />
        <StatCard
          label="Open Reports"
          value={overview.stats.open_reports}
          valueClassName="text-red-700"
        />
      </div>

      {/* Category Distribution Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Platform Machinery Coverage Across 8 Categories
          </h2>
          <button
            type="button"
            aria-expanded={showChartTable}
            onClick={() => setShowChartTable((prev) => !prev)}
            className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer shrink-0"
          >
            {showChartTable ? "Hide data table" : "View data table"}
          </button>
        </div>
        <figure aria-label="Platform Machinery Coverage Across 8 Categories">
          <figcaption className="sr-only">
            {overview.category_breakdown.map((c) => `${c.name}: ${c.count} listings`).join("; ")}
          </figcaption>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.category_breakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#15803D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
        {showChartTable && (
          <div className="overflow-x-auto pt-2 border-t border-slate-200">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Equipment listings count by agricultural category
              </caption>
              <thead className="border-b border-slate-200 text-slate-700">
                <tr>
                  <th scope="col" className="py-1.5 pr-4 font-semibold">
                    Category
                  </th>
                  <th scope="col" className="py-1.5 font-semibold text-right">
                    Listings
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.category_breakdown.map((cat) => (
                  <tr key={cat.name}>
                    <td className="py-1.5 pr-4 font-medium text-slate-900">{cat.name}</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">{cat.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Admin Tabs */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Admin governance sections"
          className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg w-fit"
        >
          {[
            {
              id: "verifications",
              label: `Owner Verifications (${overview.verifications.length})`,
            },
            { id: "reports", label: `Reported Listings (${overview.reports.length})` },
            { id: "equipment", label: `Equipment (${overview.equipment.length})` },
            { id: "users", label: `Users (${overview.users.length})` },
            { id: "bookings", label: `Bookings (${overview.bookings.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="admin-tabpanel"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === t.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div
          id="admin-tabpanel"
          role="tabpanel"
          className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto"
        >
          {tab === "verifications" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-4">Owner / Business</th>
                  <th className="py-2 pr-4">District</th>
                  <th className="py-2 pr-4">Document Ref</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.verifications.map((v) => (
                  <tr key={v.owner_user_id}>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-slate-900">{v.business_name}</div>
                      <div className="text-slate-600">{v.full_name}</div>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{v.district}</td>
                    <td className="py-3 pr-4 font-mono text-slate-700">{v.document_ref}</td>
                    <td className="py-3 pr-4 font-medium">{v.status}</td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => void handleVerifyOwner(v.owner_user_id, "approved")}
                        className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] font-semibold rounded cursor-pointer"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleVerifyOwner(v.owner_user_id, "rejected")}
                        className="px-2.5 py-1 bg-red-50 text-red-700 font-semibold rounded cursor-pointer"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "reports" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-4">Listing</th>
                  <th className="py-2 pr-4">Reporter</th>
                  <th className="py-2 pr-4">Reason</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.reports.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {r.equipment_name} ({r.district})
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{r.reporter_name}</td>
                    <td className="py-3 pr-4 text-slate-700">
                      <div>{r.reason}</div>
                      <div className="text-slate-600">{r.details}</div>
                    </td>
                    <td className="py-3 pr-4 font-medium">{r.status}</td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(r.id, "resolved", false)}
                        className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] font-semibold rounded cursor-pointer"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(r.id, "resolved", true)}
                        className="px-2.5 py-1 bg-red-50 text-red-700 font-semibold rounded cursor-pointer"
                      >
                        Flag Listing
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "equipment" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-4">Equipment</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Owner</th>
                  <th className="py-2 pr-4">Rate</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.equipment.map((eq) => (
                  <tr key={eq.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">{eq.name}</td>
                    <td className="py-3 pr-4 text-slate-600">{eq.category_name}</td>
                    <td className="py-3 pr-4 text-slate-600">
                      {eq.owner_name} · {eq.district}
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums">₹{eq.price_per_hour}/hr</td>
                    <td className="py-3 pr-4 font-medium">{eq.status}</td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => void handleEquipStatus(eq.id, "active")}
                        className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] rounded cursor-pointer"
                      >
                        Active
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEquipStatus(eq.id, "flagged")}
                        className="px-2 py-1 bg-red-50 text-red-700 rounded cursor-pointer"
                      >
                        Flag
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "users" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">State</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {u.full_name} {u.is_demo ? "(Demo)" : ""}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{u.email}</td>
                    <td className="py-3 pr-4 capitalize">{u.role}</td>
                    <td className="py-3 pr-4">{u.is_active ? "Active" : "Deactivated"}</td>
                    <td className="py-3 text-right">
                      {u.role !== "admin" && (
                        <button
                          type="button"
                          onClick={() => void handleToggleUser(u.id, u.is_active)}
                          className="px-2.5 py-1 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                        >
                          {u.is_active ? "Deactivate" : "Activate"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "bookings" && <BookingTable bookings={overview.bookings} />}
        </div>
      </div>
    </section>
  );
}

import { StatusPill } from "../../ui/StatusPill.tsx";
import { BookingTable } from "../BookingTable.tsx";
import { AdminAuditLogsTable, AdminDisputesTable } from "./AdminDisputesAndAuditTab.tsx";
import type { AdminOverviewData, AdminTab } from "./types.ts";

/** Props for AdminModerationTables tabbed governance panel. */
export interface AdminModerationTablesProps {
  tab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  overview: AdminOverviewData;
  onVerifyOwner: (ownerUserId: number, decision: "approved" | "rejected") => Promise<void>;
  onResolveReport: (id: number, status: string, flagEquipment: boolean) => Promise<void>;
  onEquipStatus: (id: number, status: string) => Promise<void>;
  onVerifyEquipDoc?: (id: number, decision: "verified" | "rejected") => Promise<void>;
  onResolveDispute?: (
    id: number,
    status: "investigating" | "resolved" | "dismissed",
    resolutionNote: string
  ) => Promise<void>;
  onToggleUser: (id: number, currentActive: number) => Promise<void>;
}

/** Tabbed admin tables for verifications, reports, disputes, equipment docs, users, bookings, and audit logs. */
export function AdminModerationTables({
  tab,
  onTabChange,
  overview,
  onVerifyOwner,
  onResolveReport,
  onEquipStatus,
  onVerifyEquipDoc,
  onResolveDispute,
  onToggleUser,
}: AdminModerationTablesProps) {
  const disputes = overview.disputes || [];
  const auditLogs = overview.audit_logs || [];
  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: "verifications", label: `Owner Verifications (${overview.verifications.length})` },
    { id: "reports", label: `Reported Listings (${overview.reports.length})` },
    { id: "disputes", label: `Disputes (${disputes.length})` },
    { id: "equipment", label: `Equipment (${overview.equipment.length})` },
    { id: "users", label: `Users (${overview.users.length})` },
    { id: "bookings", label: `Bookings (${overview.bookings.length})` },
    { id: "audit", label: `Audit Logs (${auditLogs.length})` },
  ];

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Admin governance sections"
        className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg w-fit"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="admin-tabpanel"
            onClick={() => onTabChange(t.id)}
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
                  <td className="py-3 pr-4">
                    <StatusPill status={v.status} />
                  </td>
                  <td className="py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => void onVerifyOwner(v.owner_user_id, "approved")}
                      className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] font-semibold rounded cursor-pointer"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => void onVerifyOwner(v.owner_user_id, "rejected")}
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
                  <td className="py-3 pr-4">
                    <StatusPill status={r.status} />
                  </td>
                  <td className="py-3 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void onResolveReport(r.id, "resolved", false)}
                      className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] font-semibold rounded cursor-pointer"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => void onResolveReport(r.id, "resolved", true)}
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

        {tab === "disputes" && onResolveDispute && (
          <AdminDisputesTable disputes={disputes} onResolveDispute={onResolveDispute} />
        )}

        {tab === "equipment" && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Equipment</th>
                <th className="py-2 pr-4">Owner</th>
                <th className="py-2 pr-4">Rate</th>
                <th className="py-2 pr-4">Docs</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.equipment.map((eq) => (
                <tr key={eq.id}>
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-slate-900">{eq.name}</div>
                    <div className="text-slate-600">{eq.category_name}</div>
                  </td>
                  <td className="py-3 pr-4 text-slate-600">
                    {eq.owner_name} · {eq.district}
                  </td>
                  <td className="py-3 pr-4 font-mono tabular-nums">₹{eq.price_per_hour}/hr</td>
                  <td className="py-3 pr-4 space-y-1">
                    <StatusPill status={eq.doc_verification_status || "unverified"} />
                    {eq.doc_reference && (
                      <div className="font-mono text-[11px] text-slate-600">{eq.doc_reference}</div>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusPill status={eq.status} />
                  </td>
                  <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                    {onVerifyEquipDoc && eq.doc_reference && (
                      <>
                        <button
                          type="button"
                          onClick={() => void onVerifyEquipDoc(eq.id, "verified")}
                          className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] font-medium rounded cursor-pointer"
                        >
                          Verify Doc
                        </button>
                        <button
                          type="button"
                          onClick={() => void onVerifyEquipDoc(eq.id, "rejected")}
                          className="px-2 py-1 bg-amber-50 text-amber-800 rounded cursor-pointer"
                        >
                          Reject Doc
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void onEquipStatus(eq.id, "active")}
                      className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] rounded cursor-pointer"
                    >
                      Active
                    </button>
                    <button
                      type="button"
                      onClick={() => void onEquipStatus(eq.id, "flagged")}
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
                        onClick={() => void onToggleUser(u.id, u.is_active)}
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

        {tab === "audit" && <AdminAuditLogsTable logs={auditLogs} />}
      </div>
    </div>
  );
}

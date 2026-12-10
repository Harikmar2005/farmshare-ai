import { BookingTable } from "../BookingTable.tsx";
import { AdminAuditLogsTable, AdminDisputesTable } from "./AdminDisputesAndAuditTab.tsx";
import {
  AdminEquipmentTable,
  AdminReportsTable,
  AdminUsersTable,
  AdminVerificationsTable,
} from "./AdminModerationTabPanels.tsx";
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
          <AdminVerificationsTable
            verifications={overview.verifications}
            onVerifyOwner={onVerifyOwner}
          />
        )}

        {tab === "reports" && (
          <AdminReportsTable reports={overview.reports} onResolveReport={onResolveReport} />
        )}

        {tab === "disputes" && onResolveDispute && (
          <AdminDisputesTable disputes={disputes} onResolveDispute={onResolveDispute} />
        )}

        {tab === "equipment" && (
          <AdminEquipmentTable
            equipment={overview.equipment}
            onEquipStatus={onEquipStatus}
            onVerifyEquipDoc={onVerifyEquipDoc}
          />
        )}

        {tab === "users" && <AdminUsersTable users={overview.users} onToggleUser={onToggleUser} />}

        {tab === "bookings" && <BookingTable bookings={overview.bookings} />}

        {tab === "audit" && <AdminAuditLogsTable logs={auditLogs} />}
      </div>
    </div>
  );
}

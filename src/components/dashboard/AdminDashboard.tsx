import type { UserAccount } from "../../types.ts";
import { ErrorMessage } from "../ui/ErrorMessage.tsx";
import { AdminChartPanel } from "./admin/AdminChartPanel.tsx";
import { AdminModerationTables } from "./admin/AdminModerationTables.tsx";
import { useAdminDashboard } from "./admin/useAdminDashboard.ts";
import { StatCard } from "./StatCard.tsx";

/** Props for the platform governance and moderation admin console. */
export interface AdminDashboardProps {
  /** Authenticated administrator user account. */
  user: UserAccount;
  /** Counter incremented on external booking changes to refresh metrics. */
  refreshSignal: number;
}

/** Platform operations console for verifications, reports, users, listings, and bookings. */
export function AdminDashboard({ user, refreshSignal }: AdminDashboardProps) {
  const admin = useAdminDashboard(refreshSignal);

  if (!admin.overview) {
    return (
      <div className="max-w-7xl mx-auto p-8 text-sm text-slate-600">
        {admin.adminError ? (
          <ErrorMessage message={admin.adminError} />
        ) : (
          "Loading admin console..."
        )}
      </div>
    );
  }

  const { overview } = admin;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <p className="text-xs font-medium text-[#15803D]">
          Platform Governance Console {user.is_demo ? "· Demo Admin" : ""}
        </p>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">FarmShare AI Operations</h1>
      </div>

      <ErrorMessage message={admin.adminError} />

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

      <AdminChartPanel
        categoryBreakdown={overview.category_breakdown}
        showChartTable={admin.showChartTable}
        onToggleChartTable={admin.toggleChartTable}
      />

      <AdminModerationTables
        tab={admin.tab}
        onTabChange={admin.setTab}
        overview={overview}
        onVerifyOwner={admin.handleVerifyOwner}
        onResolveReport={admin.handleResolveReport}
        onEquipStatus={admin.handleEquipStatus}
        onVerifyEquipDoc={admin.handleVerifyEquipDoc}
        onResolveDispute={admin.handleResolveDispute}
        onToggleUser={admin.handleToggleUser}
      />
    </section>
  );
}

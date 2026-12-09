import type { UserAccount } from "../types.ts";
import { AdminDashboard } from "./dashboard/AdminDashboard.tsx";
import { FarmerDashboard } from "./dashboard/FarmerDashboard.tsx";
import { OwnerDashboard } from "./dashboard/OwnerDashboard.tsx";
import type { AppSection } from "./Navbar.tsx";

/** Props for the role-routing dashboard wrapper component. */
export interface RoleDashboardViewProps {
  /** Authenticated user whose role selects the Farmer, Owner, or Admin portal. */
  user: UserAccount | null;
  /** Callback to open the authentication modal when unauthenticated. */
  onOpenAuth: () => void;
  /** Opens the equipment detail modal for a given machinery ID. */
  onSelectEquipment: (id: number) => void;
  /** Navigates to another top-level application section. */
  onNavigate: (section: AppSection) => void;
  /** Signal incremented when bookings change to trigger dashboard data reload. */
  refreshSignal: number;
  /** Updates the parent user object after profile changes. */
  onUserUpdated: (user: UserAccount) => void;
}

/** Routes authenticated users to Farmer, Equipment Owner, or Admin dashboards or shows sign-in prompt. */
export function RoleDashboardView({
  user,
  onOpenAuth,
  onSelectEquipment,
  onNavigate,
  refreshSignal,
  onUserUpdated,
}: RoleDashboardViewProps) {
  if (!user) {
    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">
            Role-Based Dashboards for Farmers, Owners & Admins
          </h1>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Sign in with your account or pick one of our 16 preloaded Tamil Nadu demonstration
            profiles to manage bookings, equipment fleets, or platform verifications.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-6 py-2.5 bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Sign In or Choose Demo Profile
          </button>
        </div>
      </section>
    );
  }

  if (user.role === "farmer") {
    return (
      <FarmerDashboard
        user={user}
        onSelectEquipment={onSelectEquipment}
        onNavigate={onNavigate}
        refreshSignal={refreshSignal}
        onUserUpdated={onUserUpdated}
      />
    );
  }

  if (user.role === "owner") {
    return <OwnerDashboard user={user} refreshSignal={refreshSignal} />;
  }

  return <AdminDashboard user={user} refreshSignal={refreshSignal} />;
}

export default RoleDashboardView;

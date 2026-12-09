import { ShieldCheck, Tractor, User } from "lucide-react";

import type { DemoAccountSummary } from "../../types.ts";
import { ErrorMessage } from "../ui/ErrorMessage.tsx";

/** Props for the demonstration account picker tab in AuthModal. */
export interface DemoAccountsTabProps {
  /** Pre-seeded demo farmer, owner, and admin summaries returned by the API. */
  demoAccounts: DemoAccountSummary[];
  /** Optional message shown if loading demo profiles failed or is disabled. */
  demoError?: string;
  /** Whether a sign-in request is currently in flight. */
  loading: boolean;
  /** Callback invoked when the user clicks a demonstration profile card. */
  onSignIn: (userId: number) => void;
}

/**
 * Renders preloaded farmer, owner, and optional admin demonstration accounts for one-click sign-in.
 */
export function DemoAccountsTab({
  demoAccounts,
  demoError,
  loading,
  onSignIn,
}: DemoAccountsTabProps) {
  const demoFarmers = demoAccounts.filter((a) => a.role === "farmer");
  const demoOwners = demoAccounts.filter((a) => a.role === "owner");
  const demoAdmins = demoAccounts.filter((a) => a.role === "admin");

  return (
    <div className="space-y-5">
      {demoError && <ErrorMessage message={demoError} />}
      <p className="text-xs text-slate-600">
        Select any demonstration profile below to explore role-specific dashboards and simulated
        bookings.
      </p>

      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
          <User className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
          <span>Demo Farmers ({demoFarmers.length})</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {demoFarmers.slice(0, 6).map((f) => (
            <button
              key={f.id}
              type="button"
              disabled={loading}
              onClick={() => onSignIn(f.id)}
              className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#15803D] hover:bg-[#F8FAF5] transition-colors cursor-pointer"
            >
              <div className="text-sm font-semibold text-slate-900">{f.full_name}</div>
              <div className="text-xs text-slate-600 mt-0.5">
                {f.farmer_district} · {f.farm_size_acres} acres · {f.primary_crops}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
          <Tractor className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
          <span>Demo Equipment Owners ({demoOwners.length})</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {demoOwners.map((o) => (
            <button
              key={o.id}
              type="button"
              disabled={loading}
              onClick={() => onSignIn(o.id)}
              className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#15803D] hover:bg-[#F8FAF5] transition-colors cursor-pointer"
            >
              <div className="text-sm font-semibold text-slate-900">{o.business_name}</div>
              <div className="text-xs text-slate-600 mt-0.5">
                {o.full_name} · {o.owner_district} · {o.verification_status}
              </div>
            </button>
          ))}
        </div>
      </div>

      {demoAdmins.length > 0 && (
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
            <ShieldCheck className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
            <span>Demo Admin</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {demoAdmins.map((a) => (
              <button
                key={a.id}
                type="button"
                disabled={loading}
                onClick={() => onSignIn(a.id)}
                className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#15803D] hover:bg-[#F8FAF5] transition-colors cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900">{a.full_name}</div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Verify owners, inspect reported listings, and view platform usage
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

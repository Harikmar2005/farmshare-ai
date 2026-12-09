import { Mic, Sparkles } from "lucide-react";

import { TAMIL_NADU_DISTRICTS } from "../../../shared/constants.ts";
import type { UserAccount } from "../../types.ts";
import type { AppSection } from "../Navbar.tsx";
import { Button } from "../ui/Button.tsx";
import { ErrorMessage } from "../ui/ErrorMessage.tsx";
import { FarmerBookingsSection } from "./farmer/FarmerBookingsSection.tsx";
import { FarmerDisputesSection } from "./farmer/FarmerDisputesSection.tsx";
import { FarmerGroupBookingsSection } from "./farmer/FarmerGroupBookingsSection.tsx";
import { FarmerProfileForm } from "./farmer/FarmerProfileForm.tsx";
import { useFarmerDashboard } from "./farmer/useFarmerDashboard.ts";

export { TAMIL_NADU_DISTRICTS };

/** Props for the farmer bookings, reviews, and farm profile workspace. */
export interface FarmerDashboardProps {
  /** Authenticated farmer user account and farm profile. */
  user: UserAccount;
  /** Opens the equipment detail and booking modal. */
  onSelectEquipment: (id: number) => void;
  /** Navigates to Marketplace, AI Matcher, or Voice AI sections. */
  onNavigate: (section: AppSection) => void;
  /** Counter incremented when bookings change externally. */
  refreshSignal: number;
  /** Propagates updated farmer profile state to the parent App. */
  onUserUpdated: (u: UserAccount) => void;
}

/** Farmer dashboard displaying farm details, nearby equipment, bookings, group rentals, and disputes. */
export function FarmerDashboard({
  user,
  onSelectEquipment,
  onNavigate,
  refreshSignal,
  onUserUpdated,
}: FarmerDashboardProps) {
  const state = useFarmerDashboard({ user, refreshSignal, onUserUpdated });

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <ErrorMessage message={state.actionError} />

      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#15803D]">
            Farmer Workspace {user.is_demo ? "· Demo Profile" : ""}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">Vanakkam, {user.full_name}</h1>
          <p className="text-sm text-slate-600 mt-1">
            {state.profile?.village}, {state.profile?.district} ·{" "}
            <span className="font-mono tabular-nums">{state.profile?.farm_size_acres} acres</span> ·
            Crops: {state.profile?.primary_crops}
          </p>
          {state.profileMsg && (
            <p role="status" className="text-xs text-[#15803D] mt-1">
              {state.profileMsg}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="soft" onClick={() => onNavigate("voice-ai")}>
            <Mic className="w-4 h-4" aria-hidden="true" />
            Tamil Voice AI
          </Button>
          <Button variant="primary" onClick={() => onNavigate("ai-matcher")}>
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            AI Equipment Match
          </Button>
          <Button
            variant="secondary"
            aria-expanded={state.editingProfile}
            aria-controls="farmer-profile-form"
            onClick={state.toggleEditingProfile}
          >
            {state.editingProfile ? "Close Profile" : "Edit Farm Details"}
          </Button>
        </div>
      </div>

      {state.editingProfile && (
        <FarmerProfileForm
          district={state.district}
          onDistrictChange={state.setDistrict}
          town={state.town}
          onTownChange={state.setTown}
          acres={state.acres}
          onAcresChange={state.setAcres}
          crops={state.crops}
          onCropsChange={state.setCrops}
          onSubmit={state.handleSaveProfile}
        />
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            Nearby Equipment Around {state.profile?.district || "Thanjavur"}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("marketplace")}
            className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
          >
            View All Marketplace
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {state.nearby.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs text-slate-600 font-mono tabular-nums">
                  {item.category_name} · {item.distance_km} km
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mt-1">{item.name}</h3>
                <div className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
                  ₹{item.price_per_hour}/hr · ₹{item.price_per_day}/day
                </div>
              </div>
              <Button variant="soft" className="w-full" onClick={() => onSelectEquipment(item.id)}>
                Book Equipment
              </Button>
            </div>
          ))}
        </div>
      </div>

      <FarmerBookingsSection
        loading={state.loading}
        upcoming={state.upcoming}
        history={state.history}
        onNavigate={onNavigate}
        onCancelBooking={state.handleCancelBooking}
        reviewBookingId={state.reviewBookingId}
        onOpenReview={state.setReviewBookingId}
        reviewRating={state.reviewRating}
        onReviewRatingChange={state.setReviewRating}
        reviewComment={state.reviewComment}
        onReviewCommentChange={state.setReviewComment}
        onSubmitReview={state.handleSubmitReview}
        onOpenDispute={state.setDisputeBookingId}
      />

      <FarmerGroupBookingsSection
        currentUserId={user.id}
        groupBookings={state.groupBookings}
        onRespond={state.handleGroupRespond}
        onCancelGroup={state.handleCancelGroup}
      />

      <FarmerDisputesSection
        disputes={state.disputes}
        disputeBookingId={state.disputeBookingId}
        disputeCategory={state.disputeCategory}
        onDisputeCategoryChange={state.setDisputeCategory}
        disputeDescription={state.disputeDescription}
        onDisputeDescriptionChange={state.setDisputeDescription}
        onCancelDisputeForm={() => state.setDisputeBookingId(null)}
        onSubmitDispute={state.handleSubmitDispute}
      />
    </section>
  );
}

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { apiFetch } from "../../lib/api.ts";
import { formatInr } from "../../lib/formatters.ts";
import type {
  BookingRecord,
  EquipmentCategory,
  EquipmentItem,
  GroupBookingRecord,
  UserAccount,
} from "../../types.ts";
import { OwnerBookingList } from "./BookingTable.tsx";
import { OwnerEquipmentForm } from "./OwnerEquipmentForm.tsx";
import { OwnerFleetTable } from "./OwnerFleetTable.tsx";
import { OwnerGroupBookingsPanel } from "./OwnerGroupBookingsPanel.tsx";
import { OwnerRevenueChart } from "./OwnerRevenueChart.tsx";
import { StatCard } from "./StatCard.tsx";

/** Props for the equipment owner management dashboard. */
export interface OwnerDashboardProps {
  /** Authenticated equipment owner account. */
  user: UserAccount;
  /** External counter bumped when a booking mutation requires refresh. */
  refreshSignal: number;
}

interface OwnerOverviewResponse {
  stats: {
    total_equipment: number;
    active_listings: number;
    pending_requests: number;
    confirmed_bookings: number;
    total_earnings: number;
  };
  listings: Array<EquipmentItem & { category_name: string }>;
  bookings: BookingRecord[];
  monthly_series: Array<{ month: string; rentals: number; revenue: number }>;
}

/**
 * Portal where equipment owners publish listings, approve bookings, confirm group requests, and verify documents.
 */
export function OwnerDashboard({ user, refreshSignal }: OwnerDashboardProps) {
  const [data, setData] = useState<OwnerOverviewResponse | null>(null);
  const [categories, setCategories] = useState<EquipmentCategory[]>([]);
  const [groupBookings, setGroupBookings] = useState<GroupBookingRecord[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formMsg, setFormMsg] = useState("");
  const [ownerError, setOwnerError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<OwnerOverviewResponse>("/api/owner/overview"),
      apiFetch<{ categories: EquipmentCategory[] }>("/api/categories"),
      apiFetch<{ group_bookings: GroupBookingRecord[] }>("/api/group-bookings"),
    ])
      .then(([oRes, cRes, gRes]) => {
        if (!active) return;
        setData(oRes);
        setCategories(cRes.categories);
        setGroupBookings(gRes.group_bookings || []);
      })
      .catch((err) => {
        if (active) {
          setOwnerError(err instanceof Error ? err.message : "Failed to load owner dashboard.");
        }
      });
    return () => {
      active = false;
    };
  }, [refreshSignal, reloadTick]);

  const loadOwner = () => setReloadTick((t) => t + 1);

  const handleBookingDecision = async (bookingId: number, status: string) => {
    setOwnerError("");
    try {
      await apiFetch(`/api/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not update booking status.");
    }
  };

  const handleGroupAction = async (groupId: number, action: "confirm" | "cancel") => {
    setOwnerError("");
    try {
      await apiFetch(`/api/group-bookings/${groupId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      setFormMsg(
        action === "confirm"
          ? `Group booking #${groupId} confirmed.`
          : `Group booking #${groupId} cancelled.`
      );
      loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not update group booking.");
    }
  };

  const handleToggleAvailable = async (item: EquipmentItem) => {
    setOwnerError("");
    try {
      await apiFetch(`/api/equipment/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not update availability.");
    }
  };

  const handleDeleteListing = async (id: number) => {
    setOwnerError("");
    try {
      await apiFetch(`/api/equipment/${id}`, { method: "DELETE" });
      loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not delete listing.");
    }
  };

  const handleBlockDate = async (equipmentId: number, blockDate: string) => {
    setOwnerError("");
    try {
      await apiFetch(`/api/equipment/${equipmentId}/availability`, {
        method: "POST",
        body: JSON.stringify({ blocked_date: blockDate, reason: "Owner maintenance / reserved" }),
      });
      setFormMsg(`Blocked ${blockDate} on equipment #${equipmentId}.`);
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not block date.");
    }
  };

  const handleSubmitDocRef = async (equipmentId: number, docReference: string) => {
    setOwnerError("");
    try {
      await apiFetch(`/api/equipment/${equipmentId}/verification`, {
        method: "PATCH",
        body: JSON.stringify({ doc_reference: docReference }),
      });
      setFormMsg(`Submitted verification document for equipment #${equipmentId}.`);
      loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not submit document reference.");
    }
  };

  if (!data) {
    return (
      <div className="max-w-7xl mx-auto p-8 text-sm text-slate-600">
        {ownerError ? (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs"
          >
            {ownerError}
          </div>
        ) : (
          "Loading owner dashboard..."
        )}
      </div>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#15803D]">
            Equipment Owner Portal {user.is_demo ? "· Demo Owner" : ""}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">{user.full_name}</h1>
        </div>
        <button
          type="button"
          aria-expanded={showAddForm}
          aria-controls="owner-add-equipment-form"
          onClick={() => setShowAddForm((p) => !p)}
          className="px-4 py-2.5 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {showAddForm ? "Close Form" : "Add New Equipment"}
        </button>
      </div>

      {ownerError && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
        >
          {ownerError}
        </div>
      )}
      {formMsg && (
        <div
          role="status"
          className="p-3 rounded-lg bg-[#DCFCE7] text-[#14532D] text-xs font-medium"
        >
          {formMsg}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label="Total Equipment" value={data.stats.total_equipment} />
        <StatCard
          label="Active Listings"
          value={data.stats.active_listings}
          valueClassName="text-[#15803D]"
        />
        <StatCard
          label="Pending Requests"
          value={data.stats.pending_requests}
          valueClassName="text-amber-700"
        />
        <StatCard label="Confirmed Bookings" value={data.stats.confirmed_bookings} />
        <StatCard
          label="Rental Earnings"
          value={formatInr(data.stats.total_earnings)}
          valueClassName="text-[#14532D]"
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {showAddForm && (
        <OwnerEquipmentForm
          categories={categories}
          onPublished={(msg) => {
            setShowAddForm(false);
            setFormMsg(msg);
            loadOwner();
          }}
          onError={setOwnerError}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <OwnerRevenueChart series={data.monthly_series} />

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Booking Requests & Active Rentals ({data.bookings.length})
          </h2>
          <OwnerBookingList
            bookings={data.bookings}
            onDecision={(id, status) => void handleBookingDecision(id, status)}
          />
        </div>
      </div>

      <OwnerGroupBookingsPanel groupBookings={groupBookings} onGroupAction={handleGroupAction} />

      <OwnerFleetTable
        listings={data.listings}
        onToggleAvailable={(item) => void handleToggleAvailable(item)}
        onDelete={(id) => void handleDeleteListing(id)}
        onBlockDate={handleBlockDate}
        onSubmitDocRef={handleSubmitDocRef}
      />
    </section>
  );
}

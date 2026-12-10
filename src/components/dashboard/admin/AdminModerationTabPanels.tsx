import { StatusPill } from "../../ui/StatusPill.tsx";
import type { AdminOverviewData } from "./types.ts";

/** Table panel for approving or rejecting owner business verification requests. */
export function AdminVerificationsTable({
  verifications,
  onVerifyOwner,
}: {
  verifications: AdminOverviewData["verifications"];
  onVerifyOwner: (ownerUserId: number, decision: "approved" | "rejected") => Promise<void>;
}) {
  return (
    <table className="w-full text-left text-xs">
      <thead className="border-b border-slate-200 text-slate-600">
        <tr>
          <th scope="col" className="py-2 pr-4">
            Owner / Business
          </th>
          <th scope="col" className="py-2 pr-4">
            District
          </th>
          <th scope="col" className="py-2 pr-4">
            Document Ref
          </th>
          <th scope="col" className="py-2 pr-4">
            Status
          </th>
          <th scope="col" className="py-2 text-right">
            Action
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {verifications.map((v) => (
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
  );
}

/** Table panel for resolving user-submitted equipment listing reports. */
export function AdminReportsTable({
  reports,
  onResolveReport,
}: {
  reports: AdminOverviewData["reports"];
  onResolveReport: (id: number, status: string, flagEquipment: boolean) => Promise<void>;
}) {
  return (
    <table className="w-full text-left text-xs">
      <thead className="border-b border-slate-200 text-slate-600">
        <tr>
          <th scope="col" className="py-2 pr-4">
            Listing
          </th>
          <th scope="col" className="py-2 pr-4">
            Reporter
          </th>
          <th scope="col" className="py-2 pr-4">
            Reason
          </th>
          <th scope="col" className="py-2 pr-4">
            Status
          </th>
          <th scope="col" className="py-2 text-right">
            Action
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {reports.map((r) => (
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
  );
}

/** Table panel for moderating equipment listings and verifying RC/owner documents. */
export function AdminEquipmentTable({
  equipment,
  onEquipStatus,
  onVerifyEquipDoc,
}: {
  equipment: AdminOverviewData["equipment"];
  onEquipStatus: (id: number, status: string) => Promise<void>;
  onVerifyEquipDoc?: (id: number, decision: "verified" | "rejected") => Promise<void>;
}) {
  return (
    <table className="w-full text-left text-xs">
      <thead className="border-b border-slate-200 text-slate-600">
        <tr>
          <th scope="col" className="py-2 pr-4">
            Equipment
          </th>
          <th scope="col" className="py-2 pr-4">
            Owner
          </th>
          <th scope="col" className="py-2 pr-4">
            Rate
          </th>
          <th scope="col" className="py-2 pr-4">
            Docs
          </th>
          <th scope="col" className="py-2 pr-4">
            Status
          </th>
          <th scope="col" className="py-2 text-right">
            Moderation
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {equipment.map((eq) => (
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
  );
}

/** Table panel for activating or deactivating farmer and owner user accounts. */
export function AdminUsersTable({
  users,
  onToggleUser,
}: {
  users: AdminOverviewData["users"];
  onToggleUser: (id: number, currentActive: number) => Promise<void>;
}) {
  return (
    <table className="w-full text-left text-xs">
      <thead className="border-b border-slate-200 text-slate-600">
        <tr>
          <th scope="col" className="py-2 pr-4">
            Name
          </th>
          <th scope="col" className="py-2 pr-4">
            Email
          </th>
          <th scope="col" className="py-2 pr-4">
            Role
          </th>
          <th scope="col" className="py-2 pr-4">
            State
          </th>
          <th scope="col" className="py-2 text-right">
            Action
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {users.map((u) => (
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
  );
}

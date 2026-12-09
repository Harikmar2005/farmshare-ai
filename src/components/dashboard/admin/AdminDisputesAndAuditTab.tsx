import type { AuditLogRecord, BookingDisputeRecord } from "../../../types.ts";
import { StatusPill } from "../../ui/StatusPill.tsx";

export interface AdminDisputesTableProps {
  disputes: BookingDisputeRecord[];
  onResolveDispute: (
    id: number,
    status: "investigating" | "resolved" | "dismissed",
    resolutionNote: string
  ) => Promise<void>;
}

/** Renders booking disputes queue with investigate, resolve, and dismiss moderation controls. */
export function AdminDisputesTable({ disputes, onResolveDispute }: AdminDisputesTableProps) {
  if (disputes.length === 0) {
    return <p className="text-xs text-slate-600 py-2">No booking disputes filed.</p>;
  }

  return (
    <table className="w-full text-left text-xs">
      <thead className="border-b border-slate-200 text-slate-600">
        <tr>
          <th className="py-2 pr-4">Booking / Machine</th>
          <th className="py-2 pr-4">Reporter</th>
          <th className="py-2 pr-4">Category & Issue</th>
          <th className="py-2 pr-4">Status</th>
          <th className="py-2 text-right">Action</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {disputes.map((d) => (
          <tr key={d.id}>
            <td className="py-3 pr-4">
              <div className="font-semibold text-slate-900">{d.equipment_name}</div>
              <div className="text-slate-600 font-mono">
                Booking #{d.booking_id} · {d.booking_date}
              </div>
            </td>
            <td className="py-3 pr-4 text-slate-700">{d.reporter_name}</td>
            <td className="py-3 pr-4 text-slate-700">
              <div className="font-medium">{d.category}</div>
              <div className="text-slate-600">{d.description}</div>
              {d.resolution_note && (
                <div className="text-[#14532D] mt-0.5">Note: {d.resolution_note}</div>
              )}
            </td>
            <td className="py-3 pr-4">
              <StatusPill status={d.status} />
            </td>
            <td className="py-3 text-right space-x-2 whitespace-nowrap">
              <button
                type="button"
                onClick={() =>
                  void onResolveDispute(
                    d.id,
                    "investigating",
                    "Reviewed by operations team; contacting parties."
                  )
                }
                className="px-2 py-1 bg-amber-50 text-amber-800 font-semibold rounded cursor-pointer"
              >
                Investigate
              </button>
              <button
                type="button"
                onClick={() =>
                  void onResolveDispute(
                    d.id,
                    "resolved",
                    "Resolved with fair adjustment confirmed."
                  )
                }
                className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] font-semibold rounded cursor-pointer"
              >
                Resolve
              </button>
              <button
                type="button"
                onClick={() =>
                  void onResolveDispute(d.id, "dismissed", "Dismissed after evidence verification.")
                }
                className="px-2 py-1 border border-slate-200 text-slate-700 rounded cursor-pointer"
              >
                Dismiss
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Renders security & platform governance audit log events. */
export function AdminAuditLogsTable({ logs }: { logs: AuditLogRecord[] }) {
  if (logs.length === 0) {
    return <p className="text-xs text-slate-600 py-2">No audit events recorded yet.</p>;
  }

  return (
    <table className="w-full text-left text-xs">
      <thead className="border-b border-slate-200 text-slate-600">
        <tr>
          <th className="py-2 pr-4">Timestamp</th>
          <th className="py-2 pr-4">Actor</th>
          <th className="py-2 pr-4">Action</th>
          <th className="py-2 pr-4">Target</th>
          <th className="py-2">Metadata</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {logs.map((log) => (
          <tr key={log.id}>
            <td className="py-2.5 pr-4 font-mono text-slate-600 whitespace-nowrap">
              {log.created_at}
            </td>
            <td className="py-2.5 pr-4 text-slate-800">
              {log.actor_name ? `${log.actor_name} (${log.actor_role})` : "System"}
            </td>
            <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">{log.action}</td>
            <td className="py-2.5 pr-4 text-slate-600 font-mono">
              {log.entity_type}
              {log.entity_id ? ` #${log.entity_id}` : ""}
            </td>
            <td className="py-2.5 font-mono text-[11px] text-slate-600 break-all">
              {log.details_json}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

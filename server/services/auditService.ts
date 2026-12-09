import { db } from "../db.ts";

export interface AuditEntryInput {
  actorUserId: number | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  details?: Record<string, unknown>;
}

/**
 * Persists a security/operations audit event in SQLite audit_logs using parameterized queries.
 */
export function recordAuditEvent(input: AuditEntryInput): void {
  try {
    db.prepare(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details_json)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      input.actorUserId,
      input.action,
      input.entityType,
      input.entityId ?? null,
      JSON.stringify(input.details ?? {})
    );
  } catch {
    // Do not crash core transactions if an optional table hasn't been initialized in a unit snippet
  }
}

export interface AuditLogRow {
  id: number;
  actor_user_id: number | null;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown>;
  created_at: string;
}

/**
 * Lists recent audit log entries for administrator review.
 */
export function listRecentAuditLogs(limit = 40): AuditLogRow[] {
  const safeLimit = Math.max(1, Math.min(200, Math.round(limit)));
  const rows = db
    .prepare(
      `SELECT al.id, al.actor_user_id, u.full_name AS actor_name, u.role AS actor_role,
              al.action, al.entity_type, al.entity_id, al.details_json, al.created_at
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id
       ORDER BY al.id DESC
       LIMIT ?`
    )
    .all(safeLimit) as Array<{
    id: number;
    actor_user_id: number | null;
    actor_name: string | null;
    actor_role: string | null;
    action: string;
    entity_type: string;
    entity_id: number | null;
    details_json: string;
    created_at: string;
  }>;

  return rows.map((row) => {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(row.details_json || "{}") as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    return {
      id: row.id,
      actor_user_id: row.actor_user_id,
      actor_name: row.actor_name,
      actor_role: row.actor_role,
      action: row.action,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      details: parsed,
      created_at: row.created_at,
    };
  });
}

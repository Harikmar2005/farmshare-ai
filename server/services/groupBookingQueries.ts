import { db } from "../db.ts";

/** Lists nearby active farmers (non-PII fields only) so organizers can invite sharing partners. */
export function listNearbyFarmersForGroup(requesterId: number, district?: string) {
  if (district && district !== "All") {
    return db
      .prepare(
        `SELECT u.id, u.full_name, fp.district, fp.town, fp.village, fp.farm_size_acres, fp.primary_crops
         FROM users u
         JOIN farmer_profiles fp ON fp.user_id = u.id
         WHERE u.role = 'farmer' AND u.is_active = 1 AND u.id != ? AND LOWER(fp.district) = LOWER(?)
         ORDER BY u.full_name ASC
         LIMIT 25`
      )
      .all(requesterId, district);
  }
  return db
    .prepare(
      `SELECT u.id, u.full_name, fp.district, fp.town, fp.village, fp.farm_size_acres, fp.primary_crops
       FROM users u
       JOIN farmer_profiles fp ON fp.user_id = u.id
       WHERE u.role = 'farmer' AND u.is_active = 1 AND u.id != ?
       ORDER BY fp.district ASC, u.full_name ASC
       LIMIT 30`
    )
    .all(requesterId);
}

/** Lists visible group bookings for the authenticated farmer, equipment owner, or admin. */
export function listGroupBookingsForUser(user: { id: number; role: "farmer" | "owner" | "admin" }) {
  let where = "1=1";
  const params: unknown[] = [];

  if (user.role === "owner") {
    where = "gb.owner_id = ?";
    params.push(user.id);
  } else if (user.role === "farmer") {
    where = `(gb.organizer_farmer_id = ?
              OR EXISTS (SELECT 1 FROM group_booking_participants p WHERE p.group_booking_id = gb.id AND p.farmer_id = ?)
              OR gb.status = 'Open')`;
    params.push(user.id, user.id);
  }

  const groups = db
    .prepare(
      `SELECT gb.*, e.name AS equipment_name, e.district, e.town,
              org.full_name AS organizer_name, own.full_name AS owner_name,
              COALESCE(op.business_name, own.full_name) AS owner_business
       FROM group_bookings gb
       JOIN equipment e ON e.id = gb.equipment_id
       JOIN users org ON org.id = gb.organizer_farmer_id
       JOIN users own ON own.id = gb.owner_id
       LEFT JOIN owner_profiles op ON op.user_id = gb.owner_id
       WHERE ${where}
       ORDER BY gb.id DESC
       LIMIT 40`
    )
    .all(...params) as Array<Record<string, unknown> & { id: number }>;

  const partStmt = db.prepare(
    `SELECT gp.id, gp.group_booking_id, gp.farmer_id, gp.allocated_share_inr, gp.contribution_inr,
            gp.status, gp.responded_at, u.full_name AS farmer_name, fp.village, fp.district
     FROM group_booking_participants gp
     JOIN users u ON u.id = gp.farmer_id
     LEFT JOIN farmer_profiles fp ON fp.user_id = gp.farmer_id
     WHERE gp.group_booking_id = ?
     ORDER BY gp.id ASC`
  );

  return groups.map((g) => {
    const participants = partStmt.all(g.id) as Array<{ status: string; contribution_inr: number }>;
    const acceptedCount = participants.filter((p) => p.status === "Accepted").length;
    const totalContributed = participants
      .filter((p) => p.status === "Accepted")
      .reduce((s, p) => s + Number(p.contribution_inr || 0), 0);
    return {
      ...g,
      accepted_count: acceptedCount,
      total_contributed_inr: totalContributed,
      participants,
    };
  });
}

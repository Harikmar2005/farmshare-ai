import { db, DISTRICT_COORDS } from "../db.ts";
import type { UserRow } from "../types.ts";

export interface RegisterInput {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  role: "farmer" | "owner";
  district: string;
  town?: string;
  village?: string;
  farm_size_acres?: number;
  primary_crops?: string;
  business_name?: string;
}

export interface ProfileUpdateInput {
  full_name?: string;
  phone?: string;
  district?: string;
  town?: string;
  village?: string;
  farm_size_acres?: number;
  primary_crops?: string;
  business_name?: string;
}

/** Loads a sanitized user object and role-specific profile without sensitive hash fields. */
export function buildUserResponse(userId: number) {
  const user = db
    .prepare(
      `SELECT id, full_name, email, phone, role, language_pref, is_demo, is_active, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as Omit<UserRow, "password_hash"> | undefined;

  if (!user) return null;

  let profile: Record<string, unknown> | null = null;
  if (user.role === "farmer") {
    profile =
      (db.prepare("SELECT * FROM farmer_profiles WHERE user_id = ?").get(userId) as
        Record<string, unknown> | undefined) || null;
  } else if (user.role === "owner") {
    profile =
      (db.prepare("SELECT * FROM owner_profiles WHERE user_id = ?").get(userId) as
        Record<string, unknown> | undefined) || null;
  }

  return { ...user, profile };
}

/** Provisions a farmer or equipment owner role profile inside the registration transaction. */
export function insertRoleProfile(userId: number, input: RegisterInput): void {
  const coords = DISTRICT_COORDS[input.district] || DISTRICT_COORDS.Thanjavur;

  if (input.role === "farmer") {
    db.prepare(
      `INSERT INTO farmer_profiles (user_id, village, town, district, latitude, longitude, farm_size_acres, primary_crops)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      input.village || input.district,
      input.town || input.district,
      input.district,
      coords.lat,
      coords.lng,
      input.farm_size_acres ?? 2.5,
      input.primary_crops || "Paddy"
    );
    return;
  }

  const biz = input.business_name || `${input.full_name} Agro Rentals`;
  db.prepare(
    `INSERT INTO owner_profiles (user_id, business_name, village, town, district, latitude, longitude, verification_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
  ).run(
    userId,
    biz,
    input.village || input.district,
    input.town || input.district,
    input.district,
    coords.lat,
    coords.lng
  );
  db.prepare(
    `INSERT INTO owner_verification (owner_user_id, document_ref, notes, status)
     VALUES (?, ?, 'Pending admin verification', 'pending')`
  ).run(userId, `REG-${userId}-${Date.now().toString().slice(-4)}`);
}

function updateFarmerProfile(
  userId: number,
  input: ProfileUpdateInput,
  coords?: { lat: number; lng: number }
): void {
  db.prepare(
    `UPDATE farmer_profiles
     SET village = COALESCE(?, village), town = COALESCE(?, town), district = COALESCE(?, district),
         latitude = COALESCE(?, latitude), longitude = COALESCE(?, longitude),
         farm_size_acres = COALESCE(?, farm_size_acres), primary_crops = COALESCE(?, primary_crops)
     WHERE user_id = ?`
  ).run(
    input.village ?? null,
    input.town ?? null,
    input.district ?? null,
    coords?.lat ?? null,
    coords?.lng ?? null,
    input.farm_size_acres ?? null,
    input.primary_crops ?? null,
    userId
  );
}

function updateOwnerProfile(
  userId: number,
  input: ProfileUpdateInput,
  coords?: { lat: number; lng: number }
): void {
  db.prepare(
    `UPDATE owner_profiles
     SET business_name = COALESCE(?, business_name), village = COALESCE(?, village),
         town = COALESCE(?, town), district = COALESCE(?, district),
         latitude = COALESCE(?, latitude), longitude = COALESCE(?, longitude)
     WHERE user_id = ?`
  ).run(
    input.business_name ?? null,
    input.village ?? null,
    input.town ?? null,
    input.district ?? null,
    coords?.lat ?? null,
    coords?.lng ?? null,
    userId
  );
}

/** Updates user contact info and role-specific location or farm details. */
export function updateUserProfile(
  userId: number,
  role: "farmer" | "owner" | "admin",
  input: ProfileUpdateInput
) {
  if (input.full_name || input.phone) {
    db.prepare(
      "UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone) WHERE id = ?"
    ).run(input.full_name ?? null, input.phone ?? null, userId);
  }

  const coords = input.district ? DISTRICT_COORDS[input.district] : undefined;
  if (role === "farmer") updateFarmerProfile(userId, input, coords);
  else if (role === "owner") updateOwnerProfile(userId, input, coords);

  return buildUserResponse(userId);
}

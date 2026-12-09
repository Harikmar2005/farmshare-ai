import crypto from "crypto";

import { hashPassword } from "./auth.ts";
import { db, DISTRICT_COORDS } from "./db.ts";
import { invalidateEquipmentCaches } from "./lib/cache.ts";
import { buildSampleBookings } from "./seed/bookings.ts";
import { SEED_CATEGORIES } from "./seed/categories.ts";
import { SEED_LISTINGS_PART_1 } from "./seed/equipmentPart1.ts";
import { SEED_LISTINGS_PART_2 } from "./seed/equipmentPart2.ts";
import { SEED_LISTINGS_PART_3 } from "./seed/equipmentPart3.ts";
import { DEMO_FARMERS, DEMO_OWNERS } from "./seed/users.ts";

/**
 * Populates initial demonstration categories, users, 28 Tamil Nadu machinery listings, bookings, and reviews if empty.
 */
export async function seedDatabase(): Promise<void> {
  const migrated = db
    .prepare(
      "UPDATE equipment SET image_url = REPLACE(image_url, '.jpg', '.webp') WHERE image_url LIKE '/src/assets/images/%.jpg'"
    )
    .run();
  if (migrated.changes > 0) {
    invalidateEquipmentCaches();
  }

  const existingUsers = db.prepare("SELECT COUNT(*) AS count FROM users").get() as {
    count: number;
  };
  if (existingUsers.count > 0) {
    return;
  }

  const demoHash = await hashPassword(crypto.randomBytes(24).toString("hex"));

  const insertUser = db.prepare(
    `INSERT INTO users (full_name, email, phone, password_hash, role, language_pref, is_demo)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertFarmerProfile = db.prepare(
    `INSERT INTO farmer_profiles (user_id, village, town, district, latitude, longitude, farm_size_acres, primary_crops, soil_type, irrigation_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertOwnerProfile = db.prepare(
    `INSERT INTO owner_profiles (user_id, business_name, village, town, district, latitude, longitude, verification_status, rating_avg, total_reviews, years_experience)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertVerification = db.prepare(
    `INSERT INTO owner_verification (owner_user_id, document_ref, notes, status)
     VALUES (?, ?, ?, ?)`
  );

  const runSeed = db.transaction(() => {
    const insertCategory = db.prepare(
      `INSERT INTO equipment_categories (slug, name, tamil_name, description, icon_key)
       VALUES (?, ?, ?, ?, ?)`
    );
    const categoryIdBySlug: Record<string, number> = {};
    for (const c of SEED_CATEGORIES) {
      const info = insertCategory.run(c.slug, c.name, c.tamil_name, c.description, c.icon_key);
      categoryIdBySlug[c.slug] = Number(info.lastInsertRowid);
    }

    const farmerIds: number[] = [];
    for (const f of DEMO_FARMERS) {
      const u = insertUser.run(f.name, f.email, f.phone, demoHash, "farmer", "ta", 1);
      const uid = Number(u.lastInsertRowid);
      farmerIds.push(uid);
      insertFarmerProfile.run(
        uid,
        f.village,
        f.town,
        f.district,
        f.lat,
        f.lng,
        f.acres,
        f.crops,
        f.soil,
        f.irrigation
      );
    }

    const ownerIds: number[] = [];
    for (const o of DEMO_OWNERS) {
      const u = insertUser.run(o.name, o.email, o.phone, demoHash, "owner", "ta", 1);
      const uid = Number(u.lastInsertRowid);
      ownerIds.push(uid);
      insertOwnerProfile.run(
        uid,
        o.business,
        o.village,
        o.town,
        o.district,
        o.lat,
        o.lng,
        o.status,
        o.rating,
        o.reviews,
        o.years
      );
      insertVerification.run(
        uid,
        o.doc,
        o.status === "verified"
          ? "Verified local custom hiring center registration and RC book."
          : "Awaiting admin verification of machinery RC and Aadhaar KYC.",
        o.status === "verified" ? "approved" : "pending"
      );
    }

    const adminInfo = insertUser.run(
      "Platform Coordinator (Demo Admin)",
      "admin.demo@farmshare.in",
      "+91 94440 00001",
      demoHash,
      "admin",
      "en",
      1
    );
    const adminId = Number(adminInfo.lastInsertRowid);

    const insertEquip = db.prepare(
      `INSERT INTO equipment (
        owner_id, category_id, name, tamil_name, description, image_url, image_kind,
        price_per_hour, price_per_day, village, town, district, latitude, longitude,
        condition, specifications_json, suitable_crops_json, suitable_activities_json,
        is_available, status, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active', 1)`
    );

    const equipIds: number[] = [];
    for (const item of [
      ...SEED_LISTINGS_PART_1,
      ...SEED_LISTINGS_PART_2,
      ...SEED_LISTINGS_PART_3,
    ]) {
      const info = insertEquip.run(
        ownerIds[item.ownerIdx],
        categoryIdBySlug[item.cat],
        item.name,
        item.tamil_name,
        item.desc,
        item.img,
        item.kind,
        item.hr,
        item.day,
        item.village,
        item.town,
        item.district,
        item.lat,
        item.lng,
        item.cond,
        JSON.stringify(item.specs),
        JSON.stringify(item.crops),
        JSON.stringify(item.acts)
      );
      equipIds.push(Number(info.lastInsertRowid));
    }

    const insertAvail = db.prepare(
      `INSERT INTO equipment_availability (equipment_id, blocked_date, reason) VALUES (?, ?, ?)`
    );
    const today = new Date();
    const fmtDate = (offsetDays: number) =>
      new Date(today.getTime() + offsetDays * 86400000).toISOString().slice(0, 10);

    insertAvail.run(equipIds[0], fmtDate(4), "Scheduled routine oil service");
    insertAvail.run(equipIds[18], fmtDate(3), "Reserved by local cooperative");

    const insertBooking = db.prepare(
      `INSERT INTO bookings (equipment_id, farmer_id, owner_id, booking_date, duration_type, duration_value, total_price, notes, status, is_simulated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const bookingIds: number[] = [];
    for (const b of buildSampleBookings(fmtDate)) {
      const info = insertBooking.run(
        equipIds[b.eIdx],
        farmerIds[b.fIdx],
        ownerIds[b.oIdx],
        b.date,
        b.type,
        b.val,
        b.price,
        b.notes,
        b.status
      );
      bookingIds.push(Number(info.lastInsertRowid));
    }

    const insertReview = db.prepare(
      `INSERT INTO reviews (booking_id, equipment_id, farmer_id, owner_id, rating, comment)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertReview.run(
      bookingIds[2],
      equipIds[14],
      farmerIds[0],
      ownerIds[0],
      5,
      "Drone finished 3.5 acres in 25 minutes without flattening any paddy hills."
    );
    insertReview.run(
      bookingIds[4],
      equipIds[10],
      farmerIds[3],
      ownerIds[1],
      5,
      "Zero diesel spend and strong discharge from 8 AM to 4 PM."
    );
    insertReview.run(
      bookingIds[6],
      equipIds[7],
      farmerIds[2],
      ownerIds[2],
      4,
      "Uniform seed depth across all 9 rows; saved two days of manual sowing."
    );
    insertReview.run(
      bookingIds[8],
      equipIds[2],
      farmerIds[8],
      ownerIds[3],
      5,
      "Prompt arrival and clean cultivator blades."
    );

    const insertNotif = db.prepare(
      `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)`
    );
    insertNotif.run(
      farmerIds[0],
      "Booking Accepted",
      "Kaveri Delta Agro Rentals accepted your Swaraj 744 XT Tractor booking.",
      "booking"
    );
    insertNotif.run(
      ownerIds[0],
      "New Booking Request",
      "Muthukumar Selvam requested Kubota 8-Row Paddy Rice Transplanter.",
      "booking"
    );
    insertNotif.run(
      adminId,
      "Owner Verification Pending",
      "Erode GreenTech Equipments submitted TN-AGR-ERD-2025-0912 for verification.",
      "admin"
    );

    const insertReport = db.prepare(
      `INSERT INTO reports (equipment_id, reporter_user_id, reason, details, status) VALUES (?, ?, ?, ?, ?)`
    );
    insertReport.run(
      equipIds[13],
      farmerIds[2],
      "Unclear hose length specification",
      "Listing mentions auxiliary pump; please confirm delivery hose pipe length with owner.",
      "open"
    );
    insertReport.run(
      equipIds[25],
      farmerIds[7],
      "Pricing clarification",
      "Clarify whether toll charges for out-of-district mandi trips are separate.",
      "resolved"
    );
  });

  runSeed();
  void DISTRICT_COORDS;
}

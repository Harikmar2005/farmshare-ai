import crypto from "crypto";
import { db, DISTRICT_COORDS } from "./db.ts";
import { hashPassword } from "./auth.ts";
import { invalidateEquipmentCaches } from "./lib/cache.ts";

const IMG_TRACTOR = "/src/assets/images/equip_tractor_rotavator_1796303237658.webp";
const IMG_HARVESTER = "/src/assets/images/equip_combine_harvester_1796303239072.webp";
const IMG_DRONE = "/src/assets/images/equip_drone_sprayer_1796303239850.webp";
const IMG_IRRIGATION = "/src/assets/images/equip_solar_irrigation_1796303239741.webp";
const IMG_TILLER = "/src/assets/images/equip_tiller_transplanter_1796303240084.webp";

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
    // 1. Seed 8 Agricultural Equipment Categories
    const categories = [
      {
        slug: "land-preparation",
        name: "Land Preparation",
        tamil_name: "நிலம் தயாரிப்பு",
        description: "Tractors, power tillers, rotavators, cultivators, disc ploughs, and harrows.",
        icon_key: "tractor",
      },
      {
        slug: "sowing-planting",
        name: "Sowing and Planting",
        tamil_name: "விதைப்பு மற்றும் நடவு",
        description:
          "Seed drills, multi-crop planters, rice transplanters, and fertilizer spreaders.",
        icon_key: "sprout",
      },
      {
        slug: "irrigation",
        name: "Irrigation",
        tamil_name: "நீர்ப்பாசனம்",
        description: "Solar and diesel water pumps, sprinkler rigs, drip kits, and water tankers.",
        icon_key: "droplets",
      },
      {
        slug: "crop-protection",
        name: "Crop Protection",
        tamil_name: "பயிர் பாதுகாப்பு",
        description:
          "Agricultural sprayers, power sprayers, drone sprayers, and inter-row weeders.",
        icon_key: "shield",
      },
      {
        slug: "harvesting",
        name: "Harvesting",
        tamil_name: "அறுவடை",
        description:
          "Track combine harvesters, paddy reapers, threshers, and sugarcane harvesters.",
        icon_key: "wheat",
      },
      {
        slug: "post-harvesting",
        name: "Post-Harvesting",
        tamil_name: "அறுவடைக்குப் பின்",
        description:
          "Grain dryers, portable rice mills, groundnut shellers, and winnowing machines.",
        icon_key: "package",
      },
      {
        slug: "transportation",
        name: "Transportation",
        tamil_name: "போக்குவரத்து",
        description: "Hydraulic farm trailers, agricultural trolleys, and rural mini trucks.",
        icon_key: "truck",
      },
      {
        slug: "small-farming-tools",
        name: "Small Farming Tools",
        tamil_name: "சிறு வேளாண் கருவிகள்",
        description: "Brush cutters, chainsaws, garden tillers, power weeders, and hand tool kits.",
        icon_key: "wrench",
      },
    ];

    const insertCategory = db.prepare(
      `INSERT INTO equipment_categories (slug, name, tamil_name, description, icon_key)
       VALUES (?, ?, ?, ?, ?)`
    );
    const categoryIdBySlug: Record<string, number> = {};
    for (const c of categories) {
      const info = insertCategory.run(c.slug, c.name, c.tamil_name, c.description, c.icon_key);
      categoryIdBySlug[c.slug] = Number(info.lastInsertRowid);
    }

    // 2. Seed 10 Demo Farmer Accounts across Tamil Nadu
    const demoFarmers = [
      {
        name: "Muthukumar Selvam",
        email: "muthukumar.demo@farmshare.in",
        phone: "+91 98421 11001",
        village: "Orathanadu",
        town: "Orathanadu",
        district: "Thanjavur",
        lat: 10.6254,
        lng: 79.2571,
        acres: 3.5,
        crops: "Paddy, Black Gram",
        soil: "Cauvery Delta Clay",
        irrigation: "Canal & Borewell",
      },
      {
        name: "Kavitha Natarajan",
        email: "kavitha.demo@farmshare.in",
        phone: "+91 98422 11002",
        village: "Lalgudi",
        town: "Lalgudi",
        district: "Trichy",
        lat: 10.8736,
        lng: 78.8174,
        acres: 2.2,
        crops: "Paddy, Banana",
        soil: "Alluvial Loam",
        irrigation: "River Canal",
      },
      {
        name: "Senthil Murugan",
        email: "senthil.demo@farmshare.in",
        phone: "+91 98423 11003",
        village: "Melur",
        town: "Melur",
        district: "Madurai",
        lat: 10.0321,
        lng: 78.3385,
        acres: 4.0,
        crops: "Paddy, Groundnut, Jasmine",
        soil: "Red Sandy Loam",
        irrigation: "Tank & Borewell",
      },
      {
        name: "Ponnusamy Kandasamy",
        email: "ponnusamy.demo@farmshare.in",
        phone: "+91 98424 11004",
        village: "Pollachi",
        town: "Pollachi",
        district: "Coimbatore",
        lat: 10.6589,
        lng: 77.0087,
        acres: 5.5,
        crops: "Coconut, Maize, Groundnut",
        soil: "Red Loam",
        irrigation: "Drip & Open Well",
      },
      {
        name: "Anandhi Rajendran",
        email: "anandhi.demo@farmshare.in",
        phone: "+91 98425 11005",
        village: "Attur",
        town: "Attur",
        district: "Salem",
        lat: 11.5944,
        lng: 78.6006,
        acres: 2.8,
        crops: "Sugarcane, Tapioca, Turmeric",
        soil: "Black Cotton & Red Loam",
        irrigation: "Borewell",
      },
      {
        name: "Karthikeyan Palanisamy",
        email: "karthik.demo@farmshare.in",
        phone: "+91 98426 11006",
        village: "Gobichettipalayam",
        town: "Gobi",
        district: "Erode",
        lat: 11.4547,
        lng: 77.4388,
        acres: 4.5,
        crops: "Turmeric, Sugarcane, Banana",
        soil: "Rich Loamy",
        irrigation: "Lower Bhavani Canal",
      },
      {
        name: "Lakshmi Narayanan",
        email: "lakshmi.demo@farmshare.in",
        phone: "+91 98427 11007",
        village: "Pattukkottai",
        town: "Pattukkottai",
        district: "Thanjavur",
        lat: 10.427,
        lng: 79.3186,
        acres: 1.8,
        crops: "Paddy, Coconut",
        soil: "Coastal Alluvial",
        irrigation: "Canal",
      },
      {
        name: "Velmurugan Subramanian",
        email: "velmurugan.demo@farmshare.in",
        phone: "+91 98428 11008",
        village: "Sriperumbudur",
        town: "Sriperumbudur",
        district: "Chennai",
        lat: 12.9675,
        lng: 79.9419,
        acres: 3.0,
        crops: "Paddy, Groundnut, Vegetables",
        soil: "Sandy Clay",
        irrigation: "Lake & Borewell",
      },
      {
        name: "Meenakshi Sundaram",
        email: "meenakshi.demo@farmshare.in",
        phone: "+91 98429 11009",
        village: "Manapparai",
        town: "Manapparai",
        district: "Trichy",
        lat: 10.6061,
        lng: 78.4262,
        acres: 2.5,
        crops: "Groundnut, Sorghum, Paddy",
        soil: "Red Loam",
        irrigation: "Borewell",
      },
      {
        name: "Aravindhan Balasubramanian",
        email: "aravind.demo@farmshare.in",
        phone: "+91 98420 11010",
        village: "Perundurai",
        town: "Perundurai",
        district: "Erode",
        lat: 11.2759,
        lng: 77.5861,
        acres: 6.0,
        crops: "Turmeric, Banana, Coconut",
        soil: "Red Gravelly Loam",
        irrigation: "Drip & Borewell",
      },
    ];

    const farmerIds: number[] = [];
    for (const f of demoFarmers) {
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

    // 3. Seed 5 Demo Equipment Owner Accounts
    const demoOwners = [
      {
        name: "Ramasamy Iyer",
        email: "kaveri.rentals.demo@farmshare.in",
        phone: "+91 94431 22001",
        business: "Kaveri Delta Agro Rentals (Demo)",
        village: "Vallam",
        town: "Thanjavur",
        district: "Thanjavur",
        lat: 10.7235,
        lng: 79.0672,
        status: "verified",
        rating: 4.9,
        reviews: 34,
        years: 9,
        doc: "TN-AGR-CH-2021-8842",
      },
      {
        name: "Shanmugam Velusamy",
        email: "kongu.machinery.demo@farmshare.in",
        phone: "+91 94432 22002",
        business: "Kongu Farm Machinery Hub (Demo)",
        village: "Sulur",
        town: "Coimbatore",
        district: "Coimbatore",
        lat: 11.0282,
        lng: 77.1257,
        status: "verified",
        rating: 4.8,
        reviews: 27,
        years: 7,
        doc: "TN-AGR-CBE-2022-4410",
      },
      {
        name: "Pandian Alagarsamy",
        email: "vaigai.agri.demo@farmshare.in",
        phone: "+91 94433 22003",
        business: "Vaigai Agri Implements (Demo)",
        village: "Thirumangalam",
        town: "Madurai",
        district: "Madurai",
        lat: 9.8245,
        lng: 77.9866,
        status: "verified",
        rating: 4.7,
        reviews: 19,
        years: 6,
        doc: "TN-AGR-MDU-2022-1938",
      },
      {
        name: "Marimuthu Chettiar",
        email: "cauvery.implements.demo@farmshare.in",
        phone: "+91 94434 22004",
        business: "Cauvery Basin Agri Co-op (Demo)",
        village: "Musiri",
        town: "Trichy",
        district: "Trichy",
        lat: 10.9532,
        lng: 78.4446,
        status: "verified",
        rating: 4.9,
        reviews: 41,
        years: 11,
        doc: "TN-AGR-TRY-2020-7715",
      },
      {
        name: "Nallasamy Gounder",
        email: "erode.greentech.demo@farmshare.in",
        phone: "+91 94435 22005",
        business: "Erode GreenTech Equipments (Demo)",
        village: "Bhavani",
        town: "Erode",
        district: "Erode",
        lat: 11.4488,
        lng: 77.6822,
        status: "pending",
        rating: 4.6,
        reviews: 8,
        years: 3,
        doc: "TN-AGR-ERD-2025-0912",
      },
    ];

    const ownerIds: number[] = [];
    for (const o of demoOwners) {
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

    // 4. Seed 1 Demo Admin Account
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

    // 5. Seed 28 Diverse Agricultural Equipment Listings across all 8 categories
    const listings = [
      // LAND PREPARATION (6 items)
      {
        ownerIdx: 0,
        cat: "land-preparation",
        name: "Swaraj 744 XT 50HP Tractor + Rotavator",
        tamil_name: "ஸ்வராஜ் 50HP டிராக்டர் & ரோட்டாவேட்டர்",
        desc: "Heavy-duty 50HP 4WD tractor paired with a 6-foot Shaktiman rotavator for rapid wetland puddling and dryland seedbed prep.",
        img: IMG_TRACTOR,
        kind: "photo",
        hr: 750,
        day: 4800,
        village: "Vallam",
        town: "Thanjavur",
        district: "Thanjavur",
        lat: 10.7235,
        lng: 79.0672,
        cond: "Excellent",
        specs: {
          Engine: "50 HP 3-Cyl Diesel",
          Drive: "4WD",
          Width: "6 ft Rotavator",
          Fuel: "Included / Hourly",
        },
        crops: ["Paddy", "Sugarcane", "Black Gram", "Maize"],
        acts: ["Paddy field preparation", "Primary tillage", "Soil pulverization"],
      },
      {
        ownerIdx: 1,
        cat: "land-preparation",
        name: "VST Shakti 130DI 13HP Power Tiller",
        tamil_name: "13HP பவர் டில்லர்",
        desc: "Compact manoeuvrable diesel power tiller ideal for small 1–3 acre terraced plots, coconut basins, and inter-cultivation.",
        img: IMG_TILLER,
        kind: "photo",
        hr: 380,
        day: 2400,
        village: "Sulur",
        town: "Coimbatore",
        district: "Coimbatore",
        lat: 11.0282,
        lng: 77.1257,
        cond: "Excellent",
        specs: {
          Engine: "13 HP Diesel",
          TillingWidth: "600 mm",
          Weight: "415 kg",
          IdealPlot: "0.5 - 3 Acres",
        },
        crops: ["Coconut", "Banana", "Turmeric", "Vegetables"],
        acts: ["Paddy field preparation", "Garden & orchard tilling", "Inter-cultivation"],
      },
      {
        ownerIdx: 3,
        cat: "land-preparation",
        name: "9-Tyne Spring Loaded Cultivator",
        tamil_name: "9-டைன் கல்டிவேட்டர்",
        desc: "Rigid frame spring-loaded cultivator attachment for breaking hardpan soil, aerating root zones, and pre-sowing tillage.",
        img: IMG_TRACTOR,
        kind: "photo",
        hr: 550,
        day: 3600,
        village: "Musiri",
        town: "Trichy",
        district: "Trichy",
        lat: 10.9532,
        lng: 78.4446,
        cond: "Good",
        specs: {
          Tynes: "9 Heavy Spring Tynes",
          WorkingWidth: "2.1 m",
          TractorReq: "40+ HP included",
          Depth: "Up to 22 cm",
        },
        crops: ["Groundnut", "Cotton", "Maize", "Sorghum"],
        acts: ["Primary tillage", "Secondary tillage", "Groundnut sowing"],
      },
      {
        ownerIdx: 2,
        cat: "land-preparation",
        name: "3-Furrow Reversible Disc Plough",
        tamil_name: "3-கலப்பை டிஸ்க் பிளவ்",
        desc: "Deep primary tillage disc plough with tractor for stony and hard black cotton soils around Madurai and Melur.",
        img: IMG_TRACTOR,
        kind: "photo",
        hr: 680,
        day: 4400,
        village: "Thirumangalam",
        town: "Madurai",
        district: "Madurai",
        lat: 9.8245,
        lng: 77.9866,
        cond: "Good",
        specs: {
          Discs: "3 x 660 mm Boron Steel",
          Depth: "25 - 30 cm",
          Tractor: "48 HP Mahindra Included",
        },
        crops: ["Sugarcane", "Cotton", "Groundnut"],
        acts: ["Deep ploughing", "Primary tillage", "Sugarcane cultivation"],
      },
      {
        ownerIdx: 4,
        cat: "land-preparation",
        name: "Hydraulic Offset Disc Harrow + Leveller",
        tamil_name: "டிஸ்க் ஹாரோ & நிலம் சமன்படுத்தி",
        desc: "16-disc hydraulic harrow with rear laser-ready levelling blade for uniform water distribution in paddy and turmeric beds.",
        img: IMG_TRACTOR,
        kind: "photo",
        hr: 700,
        day: 4600,
        village: "Bhavani",
        town: "Erode",
        district: "Erode",
        lat: 11.4488,
        lng: 77.6822,
        cond: "Excellent",
        specs: { Discs: "16 Notched Discs", LevellerWidth: "7 ft", WaterSavings: "Up to 25%" },
        crops: ["Paddy", "Turmeric", "Sugarcane"],
        acts: ["Paddy field preparation", "Field levelling", "Clod crushing"],
      },
      {
        ownerIdx: 0,
        cat: "land-preparation",
        name: "Laser Guided Land Leveller Unit",
        tamil_name: "லேசர் நிலம் சமன்படுத்தும் இயந்திரம்",
        desc: "Precision laser land leveller that reduces irrigation time by 20-30% and boosts uniform paddy germination.",
        img: IMG_TRACTOR,
        kind: "photo",
        hr: 850,
        day: 5500,
        village: "Orathanadu",
        town: "Thanjavur",
        district: "Thanjavur",
        lat: 10.6512,
        lng: 79.2231,
        cond: "Excellent",
        specs: { Accuracy: "±2 mm Laser Control", ScraperWidth: "7 ft", Tractor: "50 HP Included" },
        crops: ["Paddy", "Sugarcane", "Banana"],
        acts: ["Paddy field preparation", "Field levelling"],
      },

      // SOWING AND PLANTING (4 items)
      {
        ownerIdx: 0,
        cat: "sowing-planting",
        name: "Kubota 8-Row Paddy Rice Transplanter",
        tamil_name: "8-வரிசை நெல் நடவு இயந்திரம்",
        desc: "High-speed walk-behind & ride-on paddy transplanter covering 3–4 acres per day with uniform 30x14 cm hill spacing.",
        img: IMG_TILLER,
        kind: "photo",
        hr: 900,
        day: 5800,
        village: "Vallam",
        town: "Thanjavur",
        district: "Thanjavur",
        lat: 10.741,
        lng: 79.092,
        cond: "Excellent",
        specs: {
          Rows: "8 Rows",
          RowSpacing: "30 cm",
          Capacity: "3.5 Acres / Day",
          Operator: "Trained Pilot Included",
        },
        crops: ["Paddy"],
        acts: ["Paddy transplantation", "Sowing and planting"],
      },
      {
        ownerIdx: 2,
        cat: "sowing-planting",
        name: "9-Row Groundnut & Pulse Seed Drill",
        tamil_name: "நிலக்கடலை விதைப்பு கருவி",
        desc: "Precision pneumatic seed-cum-fertilizer drill calibrated for groundnut, green gram, black gram, and sorghum.",
        img: IMG_TILLER,
        kind: "svg:planter",
        hr: 520,
        day: 3200,
        village: "Melur",
        town: "Madurai",
        district: "Madurai",
        lat: 9.985,
        lng: 78.241,
        cond: "Good",
        specs: {
          Rows: "9 Adjustable Openers",
          Hopper: "80 kg Seed + Fertilizer",
          Coverage: "6 Acres / Day",
        },
        crops: ["Groundnut", "Black Gram", "Maize", "Sorghum"],
        acts: ["Groundnut sowing", "Sowing and planting"],
      },
      {
        ownerIdx: 1,
        cat: "sowing-planting",
        name: "4-Row Automatic Maize & Groundnut Planter",
        tamil_name: "4-வரிசை தானியங்கி விதைப்பான்",
        desc: "Inclined-plate metering planter ensuring zero seed damage and consistent depth for rainfed and irrigated groundnut.",
        img: IMG_TILLER,
        kind: "svg:planter",
        hr: 490,
        day: 2950,
        village: "Pollachi",
        town: "Coimbatore",
        district: "Coimbatore",
        lat: 10.715,
        lng: 77.042,
        cond: "Excellent",
        specs: {
          Rows: "4 Rows",
          Depth: "3 - 8 cm Adjustable",
          SeedPlate: "Interchangeable Plates",
        },
        crops: ["Groundnut", "Maize", "Cotton"],
        acts: ["Groundnut sowing", "Sowing and planting"],
      },
      {
        ownerIdx: 3,
        cat: "sowing-planting",
        name: "PTO Rotary Fertilizer Spreader (400L)",
        tamil_name: "உரமிடும் கருவி (400L)",
        desc: "Even-spread centrifugal broadcaster for basal urea, DAP, and gypsum application across large paddy and sugarcane blocks.",
        img: IMG_TRACTOR,
        kind: "svg:planter",
        hr: 420,
        day: 2500,
        village: "Lalgudi",
        town: "Trichy",
        district: "Trichy",
        lat: 10.858,
        lng: 78.795,
        cond: "Good",
        specs: {
          Hopper: "400 Litres Corrosion-Proof",
          SpreadWidth: "10 - 14 m",
          Output: "12 Acres / Hour",
        },
        crops: ["Paddy", "Sugarcane", "Maize"],
        acts: ["Basal fertilization", "Sowing and planting"],
      },

      // IRRIGATION (4 items)
      {
        ownerIdx: 1,
        cat: "irrigation",
        name: "5HP Solar Mobile Water Pump Station",
        tamil_name: "5HP சூரிய சக்தி நீரேற்று பம்ப்",
        desc: "Trailer-mounted solar photovoltaic water pump delivering zero-diesel irrigation directly to banana, turmeric, and vegetable beds.",
        img: IMG_IRRIGATION,
        kind: "photo",
        hr: 260,
        day: 1450,
        village: "Sulur",
        town: "Coimbatore",
        district: "Coimbatore",
        lat: 11.009,
        lng: 77.092,
        cond: "Excellent",
        specs: {
          Power: "5 HP DC Brushless",
          Head: "35 m Max",
          Flow: "1,40,000 L/Day",
          FuelCost: "Zero (Solar)",
        },
        crops: ["Banana", "Turmeric", "Vegetables", "Coconut"],
        acts: ["Irrigation", "Drip and sprinkler watering"],
      },
      {
        ownerIdx: 3,
        cat: "irrigation",
        name: "Kirloskar 8HP Portable Diesel Pump + 150m Pipe",
        tamil_name: "8HP டீசல் நீரேற்று பம்ப்",
        desc: "High-discharge centrifugal pump with 150m HDPE quick-coupler delivery hose for emergency paddy dewatering or canal lift.",
        img: IMG_IRRIGATION,
        kind: "photo",
        hr: 240,
        day: 1350,
        village: "Musiri",
        town: "Trichy",
        district: "Trichy",
        lat: 10.922,
        lng: 78.491,
        cond: "Good",
        specs: { Engine: "8 HP Diesel", PipeSize: "4 inch Delivery", HoseIncluded: "150 meters" },
        crops: ["Paddy", "Sugarcane", "Groundnut"],
        acts: ["Irrigation", "Field dewatering"],
      },
      {
        ownerIdx: 4,
        cat: "irrigation",
        name: "Rain-Gun High-Pressure Sprinkler Rig",
        tamil_name: "ரெயின்-கன் தெளிப்பு நீர்ப்பாசன கருவி",
        desc: "Portable tripod rain-gun system covering 1.2 acres per setting—ideal for sugarcane, groundnut, and fodder crops.",
        img: IMG_IRRIGATION,
        kind: "photo",
        hr: 220,
        day: 1200,
        village: "Bhavani",
        town: "Erode",
        district: "Erode",
        lat: 11.421,
        lng: 77.661,
        cond: "Excellent",
        specs: { Radius: "38 m Throw", Pressure: "4.5 kg/cm²", NozzleSet: "14-20 mm Brass" },
        crops: ["Sugarcane", "Groundnut", "Turmeric", "Fodder"],
        acts: ["Irrigation", "Sugarcane cultivation"],
      },
      {
        ownerIdx: 2,
        cat: "irrigation",
        name: "4000L Agricultural Water Tanker Trailer",
        tamil_name: "4000 லிட்டர் வேளாண் தண்ணீர் டேங்கர்",
        desc: "Galvanized 4000-litre mobile tanker with high-pressure discharge pump for young coconut saplings, jasmine, and remote plots.",
        img: IMG_IRRIGATION,
        kind: "svg:trailer",
        hr: 350,
        day: 2100,
        village: "Thirumangalam",
        town: "Madurai",
        district: "Madurai",
        lat: 9.865,
        lng: 78.031,
        cond: "Good",
        specs: { Capacity: "4,000 Litres", Pump: "2 inch Aux Pump", Axle: "Heavy Dual Wheel" },
        crops: ["Coconut", "Banana", "Vegetables", "Jasmine"],
        acts: ["Irrigation", "Sapling watering"],
      },

      // CROP PROTECTION (4 items)
      {
        ownerIdx: 0,
        cat: "crop-protection",
        name: "16L Agri-Drone Precision Sprayer (DGCA Certified)",
        tamil_name: "16L விவசாய ட்ரோன் தெளிப்பான்",
        desc: "Hexacopter agricultural drone with radar terrain following; sprays 1 acre in 7 minutes with 90% less water and zero crop trampling.",
        img: IMG_DRONE,
        kind: "photo",
        hr: 650,
        day: 4200,
        village: "Vallam",
        town: "Thanjavur",
        district: "Thanjavur",
        lat: 10.752,
        lng: 79.115,
        cond: "Excellent",
        specs: {
          Tank: "16 Litres",
          Swath: "5 meters",
          Speed: "7 min / Acre",
          Pilot: "Licensed Operator Included",
        },
        crops: ["Paddy", "Sugarcane", "Banana", "Coconut"],
        acts: ["Crop spraying", "Pest and nutrient spraying"],
      },
      {
        ownerIdx: 1,
        cat: "crop-protection",
        name: "Tractor-Mounted 400L Boom Sprayer",
        tamil_name: "டிராக்டர் பூம் தெளிப்பான் (400L)",
        desc: "12-metre foldable boom sprayer with anti-drift brass nozzles for uniform herbicide and fungicide coverage.",
        img: IMG_DRONE,
        kind: "photo",
        hr: 480,
        day: 2900,
        village: "Coimbatore",
        town: "Coimbatore",
        district: "Coimbatore",
        lat: 11.011,
        lng: 76.988,
        cond: "Good",
        specs: { Tank: "400 Litres", BoomWidth: "12 m", Nozzles: "24 Anti-Drip Brass" },
        crops: ["Groundnut", "Maize", "Cotton", "Sugarcane"],
        acts: ["Crop spraying", "Weed removal"],
      },
      {
        ownerIdx: 4,
        cat: "crop-protection",
        name: "Cono & Power Inter-Row Weeder (3HP)",
        tamil_name: "களை எடுக்கும் பவர் வீடர்",
        desc: "Lightweight 3HP petrol power weeder engineered for turmeric, sugarcane, cotton, and SRI paddy inter-row weeding.",
        img: IMG_TILLER,
        kind: "svg:weeder",
        hr: 210,
        day: 1150,
        village: "Gobichettipalayam",
        town: "Erode",
        district: "Erode",
        lat: 11.432,
        lng: 77.458,
        cond: "Excellent",
        specs: { Engine: "3 HP 4-Stroke", Width: "18 - 35 cm Adjustable", Weight: "24 kg" },
        crops: ["Turmeric", "Sugarcane", "Paddy", "Groundnut"],
        acts: ["Weed removal", "Inter-cultivation"],
      },
      {
        ownerIdx: 2,
        cat: "crop-protection",
        name: "High-Pressure HTP Power Sprayer Set (2 Units)",
        tamil_name: "உயர் அழுத்த பவர் ஸ்பிரேயர்",
        desc: "Portable twin-piston HTP sprayer with 100m hose reel for tall coconut trees, banana plantations, and orchard canopies.",
        img: IMG_DRONE,
        kind: "svg:sprayer",
        hr: 180,
        day: 950,
        village: "Melur",
        town: "Madurai",
        district: "Madurai",
        lat: 9.998,
        lng: 78.312,
        cond: "Good",
        specs: {
          Pressure: "40 Bar Max",
          Hose: "100 m High-Pressure",
          Reach: "Up to 35 ft Vertical",
        },
        crops: ["Coconut", "Banana", "Mango", "Vegetables"],
        acts: ["Crop spraying", "Orchard protection"],
      },

      // HARVESTING (4 items)
      {
        ownerIdx: 0,
        cat: "harvesting",
        name: "Kubota DC-70G Track Combine Harvester",
        tamil_name: "குபோட்டா கம்பைன் நெல் அறுவடை இயந்திரம்",
        desc: "Rubber-track paddy combine harvester built for wet muddy Cauvery delta fields—cuts, threshes, and bags clean grain in one pass.",
        img: IMG_HARVESTER,
        kind: "photo",
        hr: 1850,
        day: 12500,
        village: "Orathanadu",
        town: "Thanjavur",
        district: "Thanjavur",
        lat: 10.642,
        lng: 79.239,
        cond: "Excellent",
        specs: {
          Engine: "69 HP Turbo",
          CuttingWidth: "2075 mm",
          Track: "Mud-Spec Rubber Track",
          Output: "1 Acre / Hour",
        },
        crops: ["Paddy", "Black Gram"],
        acts: ["Harvesting", "Paddy harvesting"],
      },
      {
        ownerIdx: 3,
        cat: "harvesting",
        name: "Self-Propelled Vertical Conveyor Paddy Reaper",
        tamil_name: "நெல் அறுக்கும் ரீப்பர் இயந்திரம்",
        desc: "Economical walk-behind reaper that neatly lays harvested paddy and sesame in windrows—cuts labour cost by 70%.",
        img: IMG_HARVESTER,
        kind: "photo",
        hr: 450,
        day: 2700,
        village: "Lalgudi",
        town: "Trichy",
        district: "Trichy",
        lat: 10.869,
        lng: 78.804,
        cond: "Good",
        specs: { Width: "1.2 m", Fuel: "1.1 L/hr Petrol", Output: "4 Acres / Day" },
        crops: ["Paddy", "Sesame", "Sorghum"],
        acts: ["Harvesting", "Paddy harvesting"],
      },
      {
        ownerIdx: 2,
        cat: "harvesting",
        name: "High-Capacity Multi-Crop Axial Flow Thresher",
        tamil_name: "பல-பயிர் கதிர் அடிக்கும் இயந்திரம்",
        desc: "Tractor-PTO axial-flow thresher for paddy, groundnut, maize, and pulses with dual blower grain cleaning.",
        img: IMG_HARVESTER,
        kind: "svg:thresher",
        hr: 580,
        day: 3600,
        village: "Thirumangalam",
        town: "Madurai",
        district: "Madurai",
        lat: 9.835,
        lng: 78.004,
        cond: "Good",
        specs: {
          Throughput: "1.8 Tons / Hour",
          Sieves: "Paddy, Groundnut, Pulse",
          Drive: "35+ HP PTO",
        },
        crops: ["Paddy", "Groundnut", "Maize", "Black Gram"],
        acts: ["Harvesting", "Threshing"],
      },
      {
        ownerIdx: 4,
        cat: "harvesting",
        name: "Sugarcane Detrashing & Billet Cutter Rig",
        tamil_name: "கரும்பு அறுவடை & தோகை நீக்கும் கருவி",
        desc: "Compact row-friendly sugarcane harvesting rig suited for Salem and Erode 4-ft/5-ft paired row plantations.",
        img: IMG_HARVESTER,
        kind: "photo",
        hr: 1600,
        day: 10500,
        village: "Attur",
        town: "Salem",
        district: "Salem",
        lat: 11.601,
        lng: 78.591,
        cond: "Good",
        specs: {
          RowSpacing: "4 - 5 ft Paired Row",
          Output: "12 - 15 Tons / Hour",
          BilletLength: "25 cm",
        },
        crops: ["Sugarcane"],
        acts: ["Harvesting", "Sugarcane cultivation"],
      },

      // POST-HARVESTING (2 items)
      {
        ownerIdx: 0,
        cat: "post-harvesting",
        name: "Mobile Paddy & Turmeric Batch Grain Dryer (2T)",
        tamil_name: "தானிய உலர்த்தி இயந்திரம் (2 டன்)",
        desc: "Biomass-heated recirculating batch dryer to safely bring wet-season paddy and boiled turmeric down to 12% storage moisture.",
        img: IMG_HARVESTER,
        kind: "svg:postharvest",
        hr: 420,
        day: 2600,
        village: "Thanjavur",
        town: "Thanjavur",
        district: "Thanjavur",
        lat: 10.779,
        lng: 79.148,
        cond: "Excellent",
        specs: {
          Capacity: "2 Tons / Batch",
          Heating: "Husk / Biomass Burner",
          MoistureControl: "Digital Sensor",
        },
        crops: ["Paddy", "Turmeric", "Groundnut", "Maize"],
        acts: ["Post-harvest drying", "Grain processing"],
      },
      {
        ownerIdx: 3,
        cat: "post-harvesting",
        name: "Groundnut Decorticator Sheller & Winnower",
        tamil_name: "நிலக்கடலை உடைப்பு & தூற்றும் இயந்திரம்",
        desc: "Electric/diesel dual-power groundnut pod sheller and winnowing fan achieving 98% whole-kernel separation.",
        img: IMG_TILLER,
        kind: "svg:postharvest",
        hr: 260,
        day: 1500,
        village: "Manapparai",
        town: "Trichy",
        district: "Trichy",
        lat: 10.619,
        lng: 78.441,
        cond: "Good",
        specs: { Capacity: "450 kg / Hour", Motor: "3 HP Single Phase", BrokenRate: "< 2%" },
        crops: ["Groundnut", "Black Gram", "Paddy"],
        acts: ["Post-harvest shelling", "Winnowing and cleaning"],
      },

      // TRANSPORTATION (2 items)
      {
        ownerIdx: 1,
        cat: "transportation",
        name: "3.5-Ton Hydraulic Tipping Farm Trailer",
        tamil_name: "ஹைட்ராலிக் டிப்பிங் டிரெய்லர் (3.5 டன்)",
        desc: "Heavy-duty single-axle hydraulic tipping trolley with tractor haulage for paddy sacks, sugarcane, manure, and harvested produce.",
        img: IMG_TRACTOR,
        kind: "svg:trailer",
        hr: 450,
        day: 2800,
        village: "Coimbatore",
        town: "Coimbatore",
        district: "Coimbatore",
        lat: 11.031,
        lng: 76.971,
        cond: "Excellent",
        specs: {
          Payload: "3.5 Tons",
          Tipping: "Single Cylinder Hydraulic",
          SidePanels: "Removable Steel",
        },
        crops: ["Paddy", "Sugarcane", "Coconut", "Banana"],
        acts: ["Produce transport", "Manure haulage"],
      },
      {
        ownerIdx: 2,
        cat: "transportation",
        name: "1.5-Ton Rural Agri Mini Truck (With Driver)",
        tamil_name: "வேளாண் மினி லாரி (1.5 டன்)",
        desc: "Pickup mini truck for direct farm-gate to mandi/sugar-mill transport across Madurai, Salem, and Chennai corridors.",
        img: IMG_TRACTOR,
        kind: "svg:trailer",
        hr: 520,
        day: 3100,
        village: "Sriperumbudur",
        town: "Chennai",
        district: "Chennai",
        lat: 12.971,
        lng: 79.968,
        cond: "Good",
        specs: { Payload: "1,500 kg", DeckSize: "8.2 x 5.2 ft", Driver: "Included" },
        crops: ["Vegetables", "Banana", "Paddy", "Groundnut"],
        acts: ["Produce transport", "Mandi delivery"],
      },

      // SMALL FARMING TOOLS (2 items)
      {
        ownerIdx: 1,
        cat: "small-farming-tools",
        name: "Honda 4-Stroke Brush Cutter & Coconut Saw Kit",
        tamil_name: "புல் வெட்டும் பிரஷ் கட்டர் & ரம்பம்",
        desc: "Low-vibration backpack brush cutter with paddy harvester attachment + 18-inch chainsaw for bund clearing and pruning.",
        img: IMG_TILLER,
        kind: "svg:tools",
        hr: 140,
        day: 700,
        village: "Pollachi",
        town: "Coimbatore",
        district: "Coimbatore",
        lat: 10.672,
        lng: 77.022,
        cond: "Excellent",
        specs: { Engine: "35.8cc 4-Stroke", Blades: "TCT + Nylon + Paddy Guard", Weight: "7.8 kg" },
        crops: ["Coconut", "Banana", "Paddy", "Vegetables"],
        acts: ["Weed removal", "Bund clearing", "Orchard pruning"],
      },
      {
        ownerIdx: 4,
        cat: "small-farming-tools",
        name: "7HP Mini Garden Rotary Tiller & Ridger Kit",
        tamil_name: "சிறு தோட்ட ரோட்டரி டில்லர் கருவி",
        desc: "Compact petrol garden tiller with furrow ridger attachment—perfect for turmeric earthing-up and vegetable raised beds.",
        img: IMG_TILLER,
        kind: "svg:tools",
        hr: 230,
        day: 1250,
        village: "Perundurai",
        town: "Erode",
        district: "Erode",
        lat: 11.292,
        lng: 77.594,
        cond: "Excellent",
        specs: {
          Engine: "7 HP Petrol",
          TillingWidth: "45 - 85 cm",
          Attachments: "Rotary Blades + Ridger",
        },
        crops: ["Turmeric", "Vegetables", "Banana", "Groundnut"],
        acts: ["Earthing up", "Weed removal", "Raised bed preparation"],
      },
    ];

    const insertEquip = db.prepare(
      `INSERT INTO equipment (
        owner_id, category_id, name, tamil_name, description, image_url, image_kind,
        price_per_hour, price_per_day, village, town, district, latitude, longitude,
        condition, specifications_json, suitable_crops_json, suitable_activities_json,
        is_available, status, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active', 1)`
    );

    const equipIds: number[] = [];
    for (const item of listings) {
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

    // 6. Seed Sample Availability Blocks
    const insertAvail = db.prepare(
      `INSERT INTO equipment_availability (equipment_id, blocked_date, reason) VALUES (?, ?, ?)`
    );
    const today = new Date();
    const fmtDate = (offsetDays: number) => {
      const d = new Date(today.getTime() + offsetDays * 86400000);
      return d.toISOString().slice(0, 10);
    };
    insertAvail.run(equipIds[0], fmtDate(4), "Scheduled routine oil service");
    insertAvail.run(equipIds[18], fmtDate(3), "Reserved by local cooperative");

    // 7. Seed 12 Sample Bookings across statuses
    const insertBooking = db.prepare(
      `INSERT INTO bookings (equipment_id, farmer_id, owner_id, booking_date, duration_type, duration_value, total_price, notes, status, is_simulated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const sampleBookings = [
      {
        eIdx: 0,
        fIdx: 0,
        oIdx: 0,
        date: fmtDate(2),
        type: "hours",
        val: 4,
        price: 3000,
        notes: "Need puddling for 3.5 acres Samba paddy",
        status: "Accepted",
      },
      {
        eIdx: 6,
        fIdx: 0,
        oIdx: 0,
        date: fmtDate(6),
        type: "days",
        val: 1,
        price: 5800,
        notes: "8-row transplanter for main block",
        status: "Pending",
      },
      {
        eIdx: 14,
        fIdx: 0,
        oIdx: 0,
        date: fmtDate(-5),
        type: "hours",
        val: 3,
        price: 1950,
        notes: "Foliar micronutrient drone spray",
        status: "Completed",
      },
      {
        eIdx: 18,
        fIdx: 1,
        oIdx: 0,
        date: fmtDate(3),
        type: "hours",
        val: 5,
        price: 9250,
        notes: "Wet field paddy harvest near Lalgudi",
        status: "Pending",
      },
      {
        eIdx: 10,
        fIdx: 3,
        oIdx: 1,
        date: fmtDate(-8),
        type: "days",
        val: 2,
        price: 2900,
        notes: "Solar irrigation trial for coconut grove",
        status: "Completed",
      },
      {
        eIdx: 1,
        fIdx: 3,
        oIdx: 1,
        date: fmtDate(5),
        type: "days",
        val: 1,
        price: 2400,
        notes: "Coconut inter-tilling",
        status: "Accepted",
      },
      {
        eIdx: 7,
        fIdx: 2,
        oIdx: 2,
        date: fmtDate(-3),
        type: "days",
        val: 1,
        price: 3200,
        notes: "Groundnut sowing 4 acres",
        status: "Completed",
      },
      {
        eIdx: 16,
        fIdx: 5,
        oIdx: 4,
        date: fmtDate(4),
        type: "days",
        val: 2,
        price: 2300,
        notes: "Turmeric inter-row weeding",
        status: "Pending",
      },
      {
        eIdx: 2,
        fIdx: 8,
        oIdx: 3,
        date: fmtDate(-12),
        type: "hours",
        val: 4,
        price: 2200,
        notes: "Red soil preparation before monsoon",
        status: "Completed",
      },
      {
        eIdx: 24,
        fIdx: 6,
        oIdx: 1,
        date: fmtDate(7),
        type: "days",
        val: 1,
        price: 2800,
        notes: "Paddy bag transport to procurement center",
        status: "Cancelled",
      },
      {
        eIdx: 26,
        fIdx: 4,
        oIdx: 1,
        date: fmtDate(-2),
        type: "days",
        val: 2,
        price: 1400,
        notes: "Bund clearing before sugarcane harvest",
        status: "Completed",
      },
      {
        eIdx: 12,
        fIdx: 9,
        oIdx: 4,
        date: fmtDate(8),
        type: "days",
        val: 3,
        price: 3600,
        notes: "Rain-gun irrigation for young banana",
        status: "Accepted",
      },
    ];

    const bookingIds: number[] = [];
    for (const b of sampleBookings) {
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

    // 8. Seed Sample Reviews on Completed Bookings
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

    // 9. Seed Sample Notifications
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

    // 10. Seed Sample Reported Listings for Admin Dashboard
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
  // Ensure DISTRICT_COORDS is referenced cleanly
  void DISTRICT_COORDS;
}

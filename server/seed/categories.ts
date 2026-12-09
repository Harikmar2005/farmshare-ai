export interface SeedCategory {
  slug: string;
  name: string;
  tamil_name: string;
  description: string;
  icon_key: string;
}

export const SEED_CATEGORIES: SeedCategory[] = [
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
    description: "Seed drills, multi-crop planters, rice transplanters, and fertilizer spreaders.",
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
    description: "Agricultural sprayers, power sprayers, drone sprayers, and inter-row weeders.",
    icon_key: "shield",
  },
  {
    slug: "harvesting",
    name: "Harvesting",
    tamil_name: "அறுவடை",
    description: "Track combine harvesters, paddy reapers, threshers, and sugarcane harvesters.",
    icon_key: "wheat",
  },
  {
    slug: "post-harvesting",
    name: "Post-Harvesting",
    tamil_name: "அறுவடைக்குப் பின்",
    description: "Grain dryers, portable rice mills, groundnut shellers, and winnowing machines.",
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

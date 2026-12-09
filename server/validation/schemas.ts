import { z } from "zod";

import {
  BOOKING_STATUSES,
  EQUIPMENT_CONDITIONS,
  EQUIPMENT_STATUSES,
  FULFILLMENT_OPTIONS,
  INTENDED_USE_OPTIONS,
} from "../../shared/constants.ts";

export { INTENDED_USE_OPTIONS };

export const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long.")
  .max(128, "Password must not exceed 128 characters.")
  .regex(/[A-Za-z]/, "Password must contain at least one letter.")
  .regex(/[0-9]/, "Password must contain at least one number.");

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required.").max(120),
  email: z.string().trim().email("Valid email address is required.").max(160),
  phone: z.string().trim().min(8, "Valid phone number is required.").max(24),
  password: strongPasswordSchema,
  role: z.enum(["farmer", "owner"]),
  district: z.string().trim().min(2).max(80).default("Thanjavur"),
  town: z.string().trim().max(120).optional(),
  village: z.string().trim().max(120).optional(),
  farm_size_acres: z.coerce.number().min(0.1).max(1000).optional(),
  primary_crops: z.string().trim().max(255).optional(),
  business_name: z.string().trim().max(180).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  password: z.string().min(1, "Password is required.").max(128),
});

export const demoLoginSchema = z.object({
  userId: z.coerce.number().int().positive("Valid demo user ID is required."),
});

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(8).max(24).optional(),
  district: z.string().trim().min(2).max(80).optional(),
  town: z.string().trim().max(120).optional(),
  village: z.string().trim().max(120).optional(),
  farm_size_acres: z.coerce.number().min(0.1).max(1000).optional(),
  primary_crops: z.string().trim().max(255).optional(),
  business_name: z.string().trim().max(180).optional(),
});

export const createEquipmentSchema = z.object({
  category_id: z.coerce.number().int().positive(),
  name: z.string().trim().min(3).max(180),
  tamil_name: z.string().trim().max(200).optional(),
  description: z.string().trim().min(10).max(2000),
  image_url: z.string().trim().max(255).optional(),
  price_per_hour: z.coerce.number().min(50).max(50000),
  price_per_day: z.coerce.number().min(200).max(250000),
  village: z.string().trim().max(120).optional(),
  town: z.string().trim().max(120).optional(),
  district: z.string().trim().min(2).max(80),
  condition: z.enum(EQUIPMENT_CONDITIONS).default("Excellent"),
  specifications: z.record(z.string(), z.string()).optional(),
  suitable_crops: z.array(z.string().trim().max(60)).max(20).optional(),
  suitable_activities: z.array(z.string().trim().max(80)).max(20).optional(),
  doc_reference: z.string().trim().max(120).optional(),
});

export const updateEquipmentSchema = z.object({
  name: z.string().trim().min(3).max(180).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  price_per_hour: z.coerce.number().min(50).max(50000).optional(),
  price_per_day: z.coerce.number().min(200).max(250000).optional(),
  condition: z.enum(EQUIPMENT_CONDITIONS).optional(),
  is_available: z.boolean().optional(),
  district: z.string().trim().min(2).max(80).optional(),
  town: z.string().trim().max(120).optional(),
  village: z.string().trim().max(120).optional(),
});

export const availabilitySchema = z.object({
  blocked_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD format."),
  reason: z.string().trim().max(200).optional(),
  unblock: z.boolean().optional(),
});

export const createBookingSchema = z
  .object({
    equipment_id: z.coerce.number().int().positive(),
    booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Booking date must be YYYY-MM-DD."),
    duration_type: z.enum(["hours", "days"]),
    duration_value: z.coerce.number().int().min(1).max(30),
    fulfillment: z.enum(FULFILLMENT_OPTIONS).default("Pickup"),
    delivery_village: z.string().trim().max(120).optional(),
    intended_use: z.enum(INTENDED_USE_OPTIONS).optional(),
    notes: z.string().trim().max(500).optional(),
    include_operator: z.boolean().optional(),
    include_fuel: z.boolean().optional(),
    estimated_distance_km: z.coerce.number().min(0).max(200).optional(),
    disclosed_additional_fee_inr: z.coerce.number().min(0).max(50000).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.fulfillment === "Delivery" &&
      (!data.delivery_village || data.delivery_village.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["delivery_village"],
        message: "Delivery village is required when Delivery fulfillment is selected.",
      });
    }
  });

export const bookingStatusSchema = z.object({
  status: z.enum(BOOKING_STATUSES),
});

export const reviewSchema = z.object({
  booking_id: z.coerce.number().int().positive(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(3, "Please provide a short review comment.").max(800),
});

export const reportSchema = z.object({
  equipment_id: z.coerce.number().int().positive(),
  reason: z.string().trim().min(3).max(180),
  details: z.string().trim().max(1000).optional(),
});

export const adminVerificationSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
});

export const adminReportSchema = z.object({
  status: z.enum(["open", "resolved", "dismissed"]),
  flagEquipment: z.boolean().optional(),
});

export const adminUserStatusSchema = z.object({
  is_active: z.boolean(),
});

export const adminEquipmentStatusSchema = z.object({
  status: z.enum(EQUIPMENT_STATUSES),
});

export const aiMatchSchema = z.object({
  cropType: z.string().trim().min(1).max(80).default("Paddy"),
  activity: z.string().trim().min(1).max(120).default("Paddy field preparation"),
  requiredEquipment: z.string().trim().max(120).optional(),
  farmSizeAcres: z.coerce.number().min(0.1).max(1000).default(2.5),
  district: z.string().trim().min(2).max(80).default("Thanjavur"),
  requiredDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  budget: z.coerce.number().min(0).max(500000).optional(),
});

export const aiActivityPlanSchema = z.object({
  cropType: z.string().trim().min(1).max(80).default("Paddy"),
  activity: z.string().trim().min(1).max(120).default("Paddy field preparation"),
  farmSizeAcres: z.coerce.number().min(0.1).max(1000).default(2.5),
  district: z.string().trim().min(2).max(80).default("Thanjavur"),
  plannedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Planned date must be YYYY-MM-DD.")
    .optional(),
  budget: z.coerce.number().min(0).max(500000).optional(),
});

export const aiVoiceSchema = z.object({
  query: z.string().trim().min(1, "Please speak or enter a farming question.").max(500),
  language: z.enum(["ta", "en"]).default("ta"),
  district: z.string().trim().max(80).optional(),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, "Current password is required.").max(128),
  new_password: strongPasswordSchema,
});

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive("ID must be a positive integer."),
});

export const ownerUserIdParamSchema = z.object({
  ownerUserId: z.coerce.number().int().positive("Owner user ID must be a positive integer."),
});

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

export const alternativesQuerySchema = z.object({
  date: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD format.")
      .optional()
  ),
});

export const paginationQuerySchema = z.object({
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(1000).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(200).default(50)),
});

export const adminOverviewQuerySchema = z.object({
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(1000).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(200).default(100)),
});

export const equipmentQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  category: z.string().trim().max(80).optional().default(""),
  district: z.string().trim().max(80).optional().default(""),
  maxPrice: z.preprocess(
    emptyToUndefined,
    z.coerce.number().min(0).max(500000).optional().default(0)
  ),
  availableOnly: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).optional()),
  nearDistrict: z.string().trim().max(80).optional().default(""),
  sort: z.preprocess(
    emptyToUndefined,
    z.enum(["distance", "price_asc", "price_desc", "rating"]).optional().default("distance")
  ),
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(1000).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(50)),
});

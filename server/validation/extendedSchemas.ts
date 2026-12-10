import { z } from "zod";

import {
  DISPUTE_CATEGORIES,
  FULFILLMENT_OPTIONS,
  INTENDED_USE_OPTIONS,
} from "../../shared/constants.ts";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

export const weatherQuerySchema = z.object({
  district: z.string().trim().min(2).max(80).default("Thanjavur"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD format.")
    .optional(),
});

export const createGroupBookingSchema = z
  .object({
    equipment_id: z.coerce.number().int().positive(),
    booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Booking date must be YYYY-MM-DD."),
    duration_type: z.enum(["hours", "days"]).default("days"),
    duration_value: z.coerce.number().int().min(1).max(30).default(1),
    fulfillment: z.enum(FULFILLMENT_OPTIONS).default("Pickup"),
    delivery_village: z.string().trim().max(120).optional(),
    intended_use: z.enum(INTENDED_USE_OPTIONS).optional(),
    min_participants: z.coerce.number().int().min(2).max(8).default(2),
    participant_farmer_ids: z.array(z.coerce.number().int().positive()).max(8).default([]),
    include_operator: z.boolean().optional().default(false),
    include_fuel: z.boolean().optional().default(false),
    estimated_distance_km: z.coerce.number().min(0).max(200).optional(),
    notes: z.string().trim().max(500).optional(),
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

export const groupParticipantRespondSchema = z.object({
  decision: z.enum(["Accepted", "Declined", "Cancelled"]),
  contribution_inr: z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(500000).optional()),
});

export const groupBookingActionSchema = z.object({
  action: z.enum(["confirm", "cancel"]),
});

export const createDisputeSchema = z.object({
  category: z.enum(DISPUTE_CATEGORIES),
  description: z
    .string()
    .trim()
    .min(10, "Please describe the booking dispute in at least 10 characters.")
    .max(1000),
});

export const resolveDisputeSchema = z.object({
  status: z.enum(["investigating", "resolved", "dismissed"]),
  resolution_note: z.string().trim().min(3, "Resolution note is required.").max(500),
});

export const equipmentDocSubmitSchema = z.object({
  doc_reference: z
    .string()
    .trim()
    .min(4, "Provide a valid registration or RC reference (min 4 characters).")
    .max(120),
});

export const adminEquipmentDocReviewSchema = z.object({
  decision: z.enum(["verified", "rejected"]),
});

export const paymentSandboxSchema = z.object({
  method: z.enum(["UPI_SANDBOX", "CASH_ON_DELIVERY"]),
});

export const auditLogsQuerySchema = z.object({
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(200).default(40)),
});

export const nearbyFarmersQuerySchema = z.object({
  district: z.preprocess(emptyToUndefined, z.string().trim().min(2).max(80).optional()),
});

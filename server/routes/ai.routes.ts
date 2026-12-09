import { Router } from "express";
import { z } from "zod";

import { getActivityPlan, processFarmVoiceQuery, recommendEquipment } from "../ai.ts";
import { asyncHandler, validateBody } from "../middleware/errorHandler.ts";
import { createRateLimiter } from "../middleware/security.ts";
import { aiActivityPlanSchema, aiMatchSchema, aiVoiceSchema } from "../validation/schemas.ts";

const aiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 35,
  keyPrefix: "ai",
});

/**
 * Creates the Express router for Gemini AI equipment matching, activity planning, and Farm Voice AI.
 */
export function createAiRouter(): Router {
  const router = Router();

  router.use(aiRateLimiter);

  router.post(
    "/match",
    validateBody(aiMatchSchema),
    asyncHandler(async (req, res) => {
      const body = req.body as z.infer<typeof aiMatchSchema>;
      const result = await recommendEquipment({
        cropType: body.cropType,
        activity: body.activity,
        requiredEquipment: body.requiredEquipment,
        farmSizeAcres: body.farmSizeAcres,
        district: body.district,
        requiredDate: body.requiredDate,
        budget: body.budget,
      });
      res.json(result);
    })
  );

  router.post(
    "/activity-plan",
    validateBody(aiActivityPlanSchema),
    asyncHandler(async (req, res) => {
      const body = req.body as z.infer<typeof aiActivityPlanSchema>;
      const result = await getActivityPlan({
        cropType: body.cropType,
        activity: body.activity,
        farmSizeAcres: body.farmSizeAcres,
        district: body.district,
        plannedDate: body.plannedDate,
        budget: body.budget,
      });
      res.json(result);
    })
  );

  router.post(
    "/voice",
    validateBody(aiVoiceSchema),
    asyncHandler(async (req, res) => {
      const body = req.body as z.infer<typeof aiVoiceSchema>;
      const result = await processFarmVoiceQuery({
        query: body.query,
        language: body.language,
        district: body.district,
      });
      res.json(result);
    })
  );

  return router;
}

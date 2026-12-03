import { Router } from "express";
import { recommendEquipment, getActivityPlan, processFarmVoiceQuery } from "../ai.ts";
import { asyncHandler, validateBody } from "../middleware/errorHandler.ts";
import { createRateLimiter } from "../middleware/security.ts";
import { aiMatchSchema, aiActivityPlanSchema, aiVoiceSchema } from "../validation/schemas.ts";

const aiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 35,
  keyPrefix: "ai",
});

export function createAiRouter(): Router {
  const router = Router();

  router.use(aiRateLimiter);

  router.post(
    "/match",
    validateBody(aiMatchSchema),
    asyncHandler(async (req, res) => {
      const { cropType, activity, requiredEquipment, farmSizeAcres, district, requiredDate, budget } =
        req.body;
      const result = await recommendEquipment({
        cropType,
        activity,
        requiredEquipment,
        farmSizeAcres,
        district,
        requiredDate,
        budget,
      });
      res.json(result);
    })
  );

  router.post(
    "/activity-plan",
    validateBody(aiActivityPlanSchema),
    asyncHandler(async (req, res) => {
      const { cropType, activity, farmSizeAcres, district } = req.body;
      const result = await getActivityPlan({
        cropType,
        activity,
        farmSizeAcres,
        district,
      });
      res.json(result);
    })
  );

  router.post(
    "/voice",
    validateBody(aiVoiceSchema),
    asyncHandler(async (req, res) => {
      const { query, language, district } = req.body;
      const result = await processFarmVoiceQuery({
        query,
        language,
        district,
      });
      res.json(result);
    })
  );

  return router;
}

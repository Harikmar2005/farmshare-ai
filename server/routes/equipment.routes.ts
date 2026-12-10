import { Router } from "express";

import {
  type AuthenticatedRequest,
  getAuthenticatedUser,
  optionalAuth,
  requireAuth,
  requireRole,
} from "../auth.ts";
import {
  asyncHandler,
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/errorHandler.ts";
import {
  type CreateEquipmentInput,
  createEquipmentListing,
  deleteEquipmentListing,
  type EquipmentListFilters,
  getEquipmentDetail,
  getNearbyEquipmentAlternatives,
  listCategoriesWithCounts,
  listEquipment,
  submitEquipmentDocVerification,
  type UpdateEquipmentInput,
  updateEquipmentListing,
} from "../services/equipmentService.ts";
import { equipmentDocSubmitSchema } from "../validation/extendedSchemas.ts";
import {
  alternativesQuerySchema,
  createEquipmentSchema,
  equipmentQuerySchema,
  idParamSchema,
  updateEquipmentSchema,
} from "../validation/schemas.ts";

/**
 * Creates the Express router for equipment discovery and CRUD endpoints.
 */
export function createEquipmentRouter(): Router {
  const router = Router();

  router.get(
    "/categories",
    asyncHandler((_req, res) => {
      const categories = listCategoriesWithCounts();
      res.json({ categories });
    })
  );

  router.get(
    "/equipment",
    optionalAuth,
    validateQuery(equipmentQuerySchema),
    asyncHandler((_req: AuthenticatedRequest, res) => {
      const filters = res.locals.query as EquipmentListFilters;
      res.json(listEquipment(filters));
    })
  );

  router.get(
    "/equipment/:id/alternatives",
    optionalAuth,
    validateParams(idParamSchema),
    validateQuery(alternativesQuerySchema),
    asyncHandler((_req: AuthenticatedRequest, res) => {
      const { id } = res.locals.params as { id: number };
      const { date } = res.locals.query as { date?: string };
      res.json(getNearbyEquipmentAlternatives(id, date));
    })
  );

  router.get(
    "/equipment/:id",
    optionalAuth,
    validateParams(idParamSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const { id } = res.locals.params as { id: number };
      const detail = getEquipmentDetail(
        id,
        req.user ? { id: req.user.id, role: req.user.role } : undefined
      );
      res.json(detail);
    })
  );

  router.post(
    "/equipment",
    requireAuth,
    requireRole("owner", "admin"),
    validateBody(createEquipmentSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const input = req.body as CreateEquipmentInput;
      const id = createEquipmentListing(user.id, input);
      res.status(201).json({ id });
    })
  );

  router.put(
    "/equipment/:id",
    requireAuth,
    requireRole("owner", "admin"),
    validateParams(idParamSchema),
    validateBody(updateEquipmentSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id } = res.locals.params as { id: number };
      const input = req.body as UpdateEquipmentInput;
      updateEquipmentListing(id, { id: user.id, role: user.role }, input);
      res.json({ ok: true });
    })
  );

  router.delete(
    "/equipment/:id",
    requireAuth,
    requireRole("owner", "admin"),
    validateParams(idParamSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id } = res.locals.params as { id: number };
      deleteEquipmentListing(id, { id: user.id, role: user.role });
      res.json({ ok: true });
    })
  );

  router.patch(
    "/equipment/:id/verification",
    requireAuth,
    requireRole("owner", "admin"),
    validateParams(idParamSchema),
    validateBody(equipmentDocSubmitSchema),
    asyncHandler((req: AuthenticatedRequest, res) => {
      const user = getAuthenticatedUser(req);
      const { id } = res.locals.params as { id: number };
      const { doc_reference } = req.body as { doc_reference: string };
      res.json(submitEquipmentDocVerification(id, { id: user.id, role: user.role }, doc_reference));
    })
  );

  return router;
}

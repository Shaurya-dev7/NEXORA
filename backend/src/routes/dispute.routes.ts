import type { UserRole } from "@prisma/client";
import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { DisputeController } from "../controllers/dispute.controller.js";

export function registerDisputeRoutes(
  app: FastifyInstance,
  controller: DisputeController,
  requireAuth: preHandlerHookHandler,
  requireRole: (roles: UserRole[]) => preHandlerHookHandler
): void {
  app.get(
    "/disputes/arbiter/queue",
    { preHandler: [requireAuth, requireRole(["ARBITER", "ADMIN"])] },
    controller.listArbiterQueue
  );

  app.get(
    "/disputes/:milestoneId/vault-source",
    { preHandler: [requireAuth, requireRole(["ARBITER"])] },
    controller.getVaultSource
  );

  app.post(
    "/disputes/:milestoneId/evidence",
    { preHandler: [requireAuth] },
    controller.pinEvidence
  );
}

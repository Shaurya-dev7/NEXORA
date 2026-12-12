import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { EscrowController } from "../controllers/escrow.controller.js";

export function registerEscrowRoutes(
  app: FastifyInstance,
  controller: EscrowController,
  requireAuth: preHandlerHookHandler
): void {
  app.post("/escrows", { preHandler: [requireAuth] }, controller.create);
  app.get("/escrows", { preHandler: [requireAuth] }, controller.list);
  app.get("/escrows/:id", { preHandler: [requireAuth] }, controller.getById);
  app.post(
    "/escrows/:id/milestones/:milestoneId/sync-tx",
    { preHandler: [requireAuth] },
    controller.syncTx
  );
}

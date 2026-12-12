import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { AuthController } from "../controllers/auth.controller.js";

export function registerAuthRoutes(
  app: FastifyInstance,
  controller: AuthController,
  requirePrivyJwtOnly: preHandlerHookHandler
): void {
  app.post("/auth/sync", { preHandler: [requirePrivyJwtOnly] }, controller.sync);
}

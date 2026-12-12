import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { RefereeController } from "../controllers/referee.controller.js";
import { registerRawBodyJsonParser } from "../middleware/githubWebhook.js";

export function registerRefereeRoutes(
  app: FastifyInstance,
  controller: RefereeController,
  requireCallbackHmac: preHandlerHookHandler
): void {
  app.register(async (scoped) => {
    registerRawBodyJsonParser(scoped);
    scoped.post(
      "/referee/bundle/:runId",
      { preHandler: [requireCallbackHmac] },
      controller.claimBundle
    );
    scoped.post(
      "/referee/callback",
      { preHandler: [requireCallbackHmac] },
      controller.handleCallback
    );
  });
}

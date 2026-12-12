import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { WebhookController } from "../controllers/webhook.controller.js";
import { registerRawBodyJsonParser } from "../middleware/githubWebhook.js";

export function registerWebhookRoutes(
  app: FastifyInstance,
  controller: WebhookController,
  requireGithubWebhookHmac: preHandlerHookHandler
): void {
  app.register(async (scoped) => {
    registerRawBodyJsonParser(scoped);
    scoped.post(
      "/webhooks/github",
      { preHandler: [requireGithubWebhookHmac] },
      controller.handleGithub
    );
  });
}

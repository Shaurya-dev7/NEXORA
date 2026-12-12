import type { UserRole } from "@prisma/client";
import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { AuthController } from "../controllers/auth.controller.js";
import type { DisputeController } from "../controllers/dispute.controller.js";
import type { EscrowController } from "../controllers/escrow.controller.js";
import type { ReceiptController } from "../controllers/receipt.controller.js";
import type { RefereeController } from "../controllers/referee.controller.js";
import type { WebhookController } from "../controllers/webhook.controller.js";
import { registerAuthRoutes } from "./auth.routes.js";
import { registerDisputeRoutes } from "./dispute.routes.js";
import { registerEscrowRoutes } from "./escrow.routes.js";
import { registerReceiptRoutes } from "./receipt.routes.js";
import { registerRefereeRoutes } from "./referee.routes.js";
import { registerWebhookRoutes } from "./webhook.routes.js";

export interface V1Controllers {
  authController: AuthController;
  escrowController: EscrowController;
  receiptController: ReceiptController;
  disputeController: DisputeController;
  webhookController: WebhookController;
  refereeController: RefereeController;
}

export function registerV1Routes(
  app: FastifyInstance,
  controllers: V1Controllers,
  guards: {
    requireAuth: preHandlerHookHandler;
    requirePrivyJwtOnly: preHandlerHookHandler;
    requireRole: (roles: UserRole[]) => preHandlerHookHandler;
    requireGithubWebhookHmac: preHandlerHookHandler;
    requireCallbackHmac: preHandlerHookHandler;
  }
): void {
  app.register(
    async (v1) => {
      registerAuthRoutes(v1, controllers.authController, guards.requirePrivyJwtOnly);
      registerEscrowRoutes(v1, controllers.escrowController, guards.requireAuth);
      registerReceiptRoutes(v1, controllers.receiptController);
      registerDisputeRoutes(
        v1,
        controllers.disputeController,
        guards.requireAuth,
        guards.requireRole
      );
      registerWebhookRoutes(v1, controllers.webhookController, guards.requireGithubWebhookHmac);
      registerRefereeRoutes(v1, controllers.refereeController, guards.requireCallbackHmac);
    },
    { prefix: "/api/v1" }
  );
}

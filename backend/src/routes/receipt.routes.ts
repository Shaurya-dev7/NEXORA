import type { FastifyInstance } from "fastify";
import type { ReceiptController } from "../controllers/receipt.controller.js";

export function registerReceiptRoutes(
  app: FastifyInstance,
  controller: ReceiptController
): void {
  app.get(
    "/receipts/:runId",
    {
      config: {
        rateLimit: {
          max: 100,
          timeWindow: "1 minute"
        }
      }
    },
    controller.getByRunId
  );
}

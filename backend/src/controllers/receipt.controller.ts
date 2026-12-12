import type { FastifyReply, FastifyRequest } from "fastify";
import { RunIdParamSchema } from "../schemas/receipt.schema.js";
import type { EscrowService } from "../services/escrow.service.js";

export class ReceiptController {
  constructor(private readonly escrowService: EscrowService) {}

  getByRunId = async (request: FastifyRequest, reply: FastifyReply) => {
    const { runId } = RunIdParamSchema.parse(request.params);
    const receipt = await this.escrowService.getPublicReceipt(runId);

    return reply.status(200).send({
      success: true,
      data: { receipt },
      meta: { requestId: request.id }
    });
  };
}

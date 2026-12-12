import type { FastifyReply, FastifyRequest } from "fastify";
import {
  MilestoneIdParamSchema,
  PinDisputeEvidenceBodySchema
} from "../schemas/dispute.schema.js";
import type { EscrowService } from "../services/escrow.service.js";
import { UnauthorizedError } from "../utils/errors.js";

export class DisputeController {
  constructor(private readonly escrowService: EscrowService) {}

  pinEvidence = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const { milestoneId } = MilestoneIdParamSchema.parse(request.params);
    const body = PinDisputeEvidenceBodySchema.parse(request.body);
    const dispute = await this.escrowService.pinDisputeEvidence(
      request.authUser,
      milestoneId,
      body
    );

    return reply.status(201).send({
      success: true,
      data: { dispute },
      meta: { requestId: request.id }
    });
  };

  listArbiterQueue = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const disputes = await this.escrowService.listArbiterDisputes(request.authUser);

    return reply.status(200).send({
      success: true,
      data: { disputes },
      meta: { requestId: request.id }
    });
  };

  getVaultSource = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const { milestoneId } = MilestoneIdParamSchema.parse(request.params);
    const vault = await this.escrowService.getDisputedVaultSourceForArbiter(
      request.authUser,
      milestoneId
    );

    return reply
      .header("Cache-Control", "no-store")
      .status(200)
      .send({
        success: true,
        data: { vault },
        meta: { requestId: request.id }
      });
  };
}

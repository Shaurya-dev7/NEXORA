import type { FastifyReply, FastifyRequest } from "fastify";
import {
  CreateEscrowBodySchema,
  EscrowIdParamSchema,
  SyncMilestoneTxBodySchema,
  SyncMilestoneTxParamsSchema
} from "../schemas/escrow.schema.js";
import type { EscrowService } from "../services/escrow.service.js";
import { UnauthorizedError } from "../utils/errors.js";

export class EscrowController {
  constructor(private readonly escrowService: EscrowService) {}

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const body = CreateEscrowBodySchema.parse(request.body);
    const escrow = await this.escrowService.createEscrow(request.authUser, body);

    return reply.status(201).send({
      success: true,
      data: { escrow },
      meta: { requestId: request.id }
    });
  };

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const escrows = await this.escrowService.listEscrows(request.authUser);

    return reply.status(200).send({
      success: true,
      data: { escrows },
      meta: { requestId: request.id }
    });
  };

  getById = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const { id } = EscrowIdParamSchema.parse(request.params);
    const escrow = await this.escrowService.getEscrowById(request.authUser, id);

    return reply.status(200).send({
      success: true,
      data: { escrow },
      meta: { requestId: request.id }
    });
  };

  syncTx = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError();
    }
    const { id, milestoneId } = SyncMilestoneTxParamsSchema.parse(request.params);
    const { txHash } = SyncMilestoneTxBodySchema.parse(request.body);
    const result = await this.escrowService.syncMilestoneTransaction(
      request.authUser,
      id,
      milestoneId,
      txHash as `0x${string}`
    );

    return reply.status(200).send({
      success: true,
      data: result,
      meta: { requestId: request.id }
    });
  };
}

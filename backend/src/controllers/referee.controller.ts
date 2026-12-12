import type { FastifyReply, FastifyRequest } from "fastify";
import {
  BundleClaimBodySchema,
  BundleClaimParamSchema,
  RefereeCallbackBodySchema
} from "../schemas/referee.schema.js";
import type { RefereeService } from "../services/referee.service.js";

export class RefereeController {
  constructor(private readonly refereeService: RefereeService) {}

  claimBundle = async (request: FastifyRequest, reply: FastifyReply) => {
    const { runId } = BundleClaimParamSchema.parse(request.params);
    const { commitSha } = BundleClaimBodySchema.parse(request.body);
    const bundle = await this.refereeService.releaseBundleForRun(runId, commitSha);

    return reply.status(200).send({
      success: true,
      data: bundle,
      meta: { requestId: request.id }
    });
  };

  handleCallback = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = RefereeCallbackBodySchema.parse(request.body);
    const result = await this.refereeService.handleRefereeCallback(body);

    return reply.status(200).send({
      success: true,
      data: result,
      meta: { requestId: request.id }
    });
  };
}

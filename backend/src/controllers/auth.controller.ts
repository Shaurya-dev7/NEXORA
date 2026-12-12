import type { FastifyReply, FastifyRequest } from "fastify";
import { AuthSyncBodySchema } from "../schemas/auth.schema.js";
import type { AuthService } from "../services/auth.service.js";
import { UnauthorizedError } from "../utils/errors.js";

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  sync = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.privyDid) {
      throw new UnauthorizedError();
    }
    const body = AuthSyncBodySchema.parse(request.body ?? {});
    const user = await this.authService.syncUser(request.privyDid, body);

    return reply.status(200).send({
      success: true,
      data: { user },
      meta: { requestId: request.id }
    });
  };
}

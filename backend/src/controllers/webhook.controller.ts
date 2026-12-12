import type { FastifyReply, FastifyRequest } from "fastify";
import type { RefereeService } from "../services/referee.service.js";
import { ValidationError } from "../utils/errors.js";

export class WebhookController {
  constructor(private readonly refereeService: RefereeService) {}

  handleGithub = async (request: FastifyRequest, reply: FastifyReply) => {
    const eventHeader = request.headers["x-github-event"];
    const eventName = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;
    if (!eventName) {
      throw new ValidationError("Missing X-GitHub-Event header");
    }

    const result = await this.refereeService.handleGithubWebhook(eventName, request.body);

    return reply.status(202).send({
      success: true,
      data: result,
      meta: { requestId: request.id }
    });
  };
}

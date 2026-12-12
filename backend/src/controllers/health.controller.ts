import type { FastifyReply, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { IndexerService } from "../services/indexer.service.js";

export class HealthController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly indexerService: IndexerService
  ) {}

  check = async (request: FastifyRequest, reply: FastifyReply) => {
    let dbOk = false;
    let dbError: string | undefined;

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch (err) {
      dbError = err instanceof Error ? err.message : "Database unreachable";
    }

    const rpc = await this.indexerService.checkRpcHealth();
    const healthy = dbOk && rpc.ok;

    return reply.status(healthy ? 200 : 503).send({
      success: healthy,
      data: {
        status: healthy ? "ok" : "degraded",
        database: dbOk ? { ok: true } : { ok: false, error: dbError },
        blockchainRpc: rpc
      },
      meta: { requestId: request.id }
    });
  };
}

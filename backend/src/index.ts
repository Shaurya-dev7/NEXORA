import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { createPrivyVerifier } from "./middleware/auth.js";
import { createBasePublicClient } from "./services/indexer.service.js";
import { getEnv } from "./utils/env.js";
import { createLogger } from "./utils/logger.js";
import { disconnectPrisma, getPrismaClient } from "./utils/prisma.js";

async function createServer(): Promise<FastifyInstance> {
  const env = getEnv();
  const logger = createLogger();
  const prisma = getPrismaClient();
  const privyVerifier = createPrivyVerifier(env.PRIVY_APP_ID, env.PRIVY_APP_SECRET);
  const publicClient = createBasePublicClient({
    chainId: env.CHAIN_ID,
    primaryRpcUrl: env.BASE_RPC_URL,
    fallbackRpcUrl: env.BASE_FALLBACK_RPC_URL
  });

  const { app, signerService } = await buildApp({
    env,
    prisma,
    logger,
    privyVerifier,
    publicClient
  });

  if (process.env.VERCEL) {
    await app.ready();
    return app;
  }

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down NEXORA backend");
    await app.close();
    await disconnectPrisma();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  logger.info(
    { port: env.PORT, chainId: env.CHAIN_ID, refereeAddress: signerService.getAddress() },
    "NEXORA backend listening"
  );

  return app;
}

const app = await createServer().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});

export default app;

import { randomUUID } from "node:crypto";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type { PrismaClient } from "@prisma/client";
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import type { Logger } from "pino";
import { AuthController } from "./controllers/auth.controller.js";
import { DisputeController } from "./controllers/dispute.controller.js";
import { EscrowController } from "./controllers/escrow.controller.js";
import { HealthController } from "./controllers/health.controller.js";
import { ReceiptController } from "./controllers/receipt.controller.js";
import { RefereeController } from "./controllers/referee.controller.js";
import { WebhookController } from "./controllers/webhook.controller.js";
import { buildAuthMiddleware, type PrivyTokenVerifier } from "./middleware/auth.js";
import { registerErrorHandler } from "./middleware/errorHandler.js";
import {
  buildCallbackHmacGuard,
  buildGithubWebhookGuard
} from "./middleware/githubWebhook.js";
import { DisputeRepository } from "./repositories/dispute.repository.js";
import { EscrowRepository } from "./repositories/escrow.repository.js";
import { RefereeRunRepository } from "./repositories/refereeRun.repository.js";
import { UserRepository } from "./repositories/user.repository.js";
import { VaultRepository } from "./repositories/vault.repository.js";
import { registerHealthRoutes } from "./routes/health.routes.js";
import { registerV1Routes } from "./routes/index.js";
import { AuthService } from "./services/auth.service.js";
import { EscrowService } from "./services/escrow.service.js";
import { type GithubAppGateway, GithubService } from "./services/github.service.js";
import { type ChainRpcClient, IndexerService } from "./services/indexer.service.js";
import { RefereeService } from "./services/referee.service.js";
import { SignerService } from "./services/signer.service.js";
import { VaultService } from "./services/vault.service.js";
import type { AppEnv } from "./utils/env.js";

export interface AppDependencies {
  env: AppEnv;
  prisma: PrismaClient;
  logger: Logger;
  privyVerifier: PrivyTokenVerifier;
  publicClient: ChainRpcClient;
  githubGateway?: GithubAppGateway;
  scheduleAsync?: (task: () => Promise<void>) => void;
}

export async function buildApp(deps: AppDependencies): Promise<{
  app: FastifyInstance;
  signerService: SignerService;
  indexerService: IndexerService;
  vaultService: VaultService;
  refereeService: RefereeService;
}> {
  const app = Fastify({
    logger: deps.logger as FastifyBaseLogger,
    genReqId: () => randomUUID(),
    bodyLimit: 15 * 1024 * 1024 // accommodates <=10MB hidden test archive base64 + metadata
  });

  await app.register(cors, {
    origin: [deps.env.FRONTEND_URL],
    credentials: true
  });
  await app.register(helmet);
  await app.register(rateLimit, {
    global: true,
    max: 100,
    timeWindow: "1 minute"
  });

  registerErrorHandler(app);

  // Repositories
  const userRepo = new UserRepository(deps.prisma);
  const escrowRepo = new EscrowRepository(deps.prisma);
  const vaultRepo = new VaultRepository(deps.prisma);
  const refereeRunRepo = new RefereeRunRepository(deps.prisma);
  const disputeRepo = new DisputeRepository(deps.prisma);

  // Services
  const authService = new AuthService(userRepo);
  const vaultService = new VaultService(deps.env.VAULT_MASTER_KEY);
  const indexerService = new IndexerService(
    deps.prisma,
    deps.publicClient,
    deps.env.ESCROW_CONTRACT_ADDRESS as `0x${string}`,
    deps.logger
  );
  const escrowService = new EscrowService(
    escrowRepo,
    userRepo,
    refereeRunRepo,
    disputeRepo,
    vaultService,
    vaultRepo,
    deps.logger,
    indexerService
  );
  const signerService = new SignerService({
    refereePrivateKey: deps.env.REFEREE_PRIVATE_KEY as `0x${string}`,
    chainId: deps.env.CHAIN_ID,
    verifyingContract: deps.env.ESCROW_CONTRACT_ADDRESS as `0x${string}`
  });
  const githubGateway =
    deps.githubGateway ??
    new GithubService(
      {
        appId: deps.env.GITHUB_APP_ID,
        privateKey: deps.env.GITHUB_PRIVATE_KEY
      },
      deps.logger
    );
  const refereeService = new RefereeService(
    refereeRunRepo,
    vaultRepo,
    vaultService,
    signerService,
    githubGateway,
    {
      runnerOwner: deps.env.RUNNER_REPO_OWNER,
      runnerRepo: deps.env.RUNNER_REPO_NAME,
      workflowFile: deps.env.REFEREE_WORKFLOW_FILE,
      frontendUrl: deps.env.FRONTEND_URL,
      scheduleAsync: deps.scheduleAsync
    },
    deps.logger
  );

  // Middleware
  const { requireAuth, requirePrivyJwtOnly, requireRole } = buildAuthMiddleware(
    deps.privyVerifier,
    userRepo
  );
  const requireGithubWebhookHmac = buildGithubWebhookGuard(deps.env.GITHUB_WEBHOOK_SECRET);
  const requireCallbackHmac = buildCallbackHmacGuard(deps.env.REFEREE_CALLBACK_SECRET);

  // Controllers
  const healthController = new HealthController(deps.prisma, indexerService);
  const authController = new AuthController(authService);
  const escrowController = new EscrowController(escrowService);
  const receiptController = new ReceiptController(escrowService);
  const disputeController = new DisputeController(escrowService);
  const webhookController = new WebhookController(refereeService);
  const refereeController = new RefereeController(refereeService);

  // Routes
  registerHealthRoutes(app, healthController);
  registerV1Routes(
    app,
    {
      authController,
      escrowController,
      receiptController,
      disputeController,
      webhookController,
      refereeController
    },
    {
      requireAuth,
      requirePrivyJwtOnly,
      requireRole,
      requireGithubWebhookHmac,
      requireCallbackHmac
    }
  );

  return { app, signerService, indexerService, vaultService, refereeService };
}

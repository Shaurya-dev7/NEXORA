import type { PrismaClient, User } from "@prisma/client";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import type { PrivyTokenVerifier } from "../middleware/auth.js";
import type { ChainRpcClient } from "../services/indexer.service.js";
import type { AppEnv } from "../utils/env.js";
import { createLogger } from "../utils/logger.js";

const TEST_ENV: AppEnv = {
  NODE_ENV: "test",
  PORT: 4000,
  FRONTEND_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/nexora",
  VAULT_MASTER_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  REFEREE_PRIVATE_KEY:
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  REFEREE_CALLBACK_SECRET: "test-callback-secret-123456",
  BASE_RPC_URL: "https://sepolia.base.org",
  CHAIN_ID: 84532,
  ESCROW_CONTRACT_ADDRESS: "0x1111111111111111111111111111111111111111",
  USDC_CONTRACT_ADDRESS: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  PRIVY_APP_ID: "test-privy-app",
  PRIVY_APP_SECRET: "test-privy-secret",
  RUNNER_REPO_OWNER: "your-github-username",
  RUNNER_REPO_NAME: "NEXORA",
  REFEREE_WORKFLOW_FILE: "nexora-referee.yml",
  BACKEND_PUBLIC_URL: "http://localhost:4000"
};

const CLIENT_ID = "11111111-1111-4111-8111-111111111111";
const STRANGER_ID = "22222222-2222-4222-8222-222222222222";
const ESCROW_ID = "33333333-3333-4333-8333-333333333333";
const MILESTONE_ID = "44444444-4444-4444-8444-444444444444";
const RUN_ID = "55555555-5555-4555-8555-555555555555";
const DISPUTE_ID = "66666666-6666-4666-8666-666666666666";

const CLIENT_USER: User = {
  id: CLIENT_ID,
  privyDid: "did:privy:client",
  githubId: "gh-1",
  githubUsername: "client-dev",
  email: "client@nexora.dev",
  walletAddress: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  role: "USER",
  createdAt: new Date("2026-12-01T00:00:00Z")
};

const STRANGER_USER: User = {
  id: STRANGER_ID,
  privyDid: "did:privy:stranger",
  githubId: "gh-2",
  githubUsername: "stranger",
  email: "stranger@nexora.dev",
  walletAddress: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  role: "USER",
  createdAt: new Date("2026-12-01T00:00:00Z")
};

function createMockPrisma() {
  const usersByDid = new Map<string, User>([
    [CLIENT_USER.privyDid, CLIENT_USER],
    [STRANGER_USER.privyDid, STRANGER_USER]
  ]);

  const prismaMock = {
    $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
    user: {
      findUnique: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if (where.privyDid) return usersByDid.get(where.privyDid) ?? null;
        if (where.walletAddress) {
          for (const u of usersByDid.values()) {
            if (u.walletAddress === where.walletAddress) return u;
          }
        }
        if (where.githubId) {
          for (const u of usersByDid.values()) {
            if (u.githubId === where.githubId) return u;
          }
        }
        return null;
      }),
      upsert: vi.fn(async ({ create }: { create: Partial<User> }) => ({
        ...CLIENT_USER,
        ...create
      }))
    },
    escrow: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: ESCROW_ID,
        onchainEscrowId: null,
        clientId: data.clientId,
        developerId: data.developerId ?? null,
        developerWallet: data.developerWallet,
        developerGithub: data.developerGithub ?? null,
        repoFullName: data.repoFullName,
        repoInstallationId: null,
        chainId: data.chainId,
        createdAt: new Date("2026-12-01T00:00:00Z"),
        client: {
          id: CLIENT_USER.id,
          githubUsername: CLIENT_USER.githubUsername,
          walletAddress: CLIENT_USER.walletAddress
        },
        developer: null,
        milestones: [
          {
            id: MILESTONE_ID,
            escrowId: ESCROW_ID,
            onchainMilestoneId: null,
            title: "Build Auth API",
            amountUsdcUnits: 1_000_000_000n,
            minFloorBps: 7_000,
            challengeWindowSec: 172_800,
            deadlineAt: new Date("2027-01-01T00:00:00Z"),
            specHash: `0x${"11".repeat(32)}`,
            publicTestsHash: `0x${"22".repeat(32)}`,
            hiddenTestsHash: `0x${"33".repeat(32)}`,
            status: "DRAFT",
            verifiedScoreBps: null,
            verifiedCommitSha: null,
            challengeDeadlineAt: null,
            negotiationDeadlineAt: null,
            updatedAt: new Date("2026-12-01T00:00:00Z"),
            testVault: {
              id: "77777777-7777-4777-8777-777777777777",
              runnerType: "PYTEST",
              weightsJson: { public: 3000, hidden: 7000 },
              purgedAt: null
            },
            refereeRuns: [],
            disputes: []
          }
        ]
      })),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id !== ESCROW_ID) return null;
        return {
          id: ESCROW_ID,
          onchainEscrowId: null,
          clientId: CLIENT_ID,
          developerId: null,
          developerWallet: "0xcccccccccccccccccccccccccccccccccccccccc",
          developerGithub: "dev-handle",
          repoFullName: "nexora/demo",
          repoInstallationId: null,
          chainId: 84532,
          createdAt: new Date("2026-12-01T00:00:00Z"),
          client: {
            id: CLIENT_USER.id,
            githubUsername: CLIENT_USER.githubUsername,
            walletAddress: CLIENT_USER.walletAddress
          },
          developer: null,
          milestones: []
        };
      }),
      findMany: vi.fn().mockResolvedValue([])
    },
    milestone: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id !== MILESTONE_ID) return null;
        return {
          id: MILESTONE_ID,
          status: "DISPUTED_NEGOTIATION",
          escrow: {
            clientId: CLIENT_ID,
            developerId: null,
            developerWallet: "0xcccccccccccccccccccccccccccccccccccccccc"
          }
        };
      })
    },
    refereeRun: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id !== RUN_ID) return null;
        return {
          id: RUN_ID,
          milestoneId: MILESTONE_ID,
          commitSha: "a".repeat(40),
          prNumber: 12,
          status: "PASSED",
          scoreBps: 8_000,
          sanitizedLog: "10/10 public, 8/10 hidden passed",
          receiptNonce: 1n,
          refereeSignature: "0xdeadbeef",
          txHash: `0x${"ab".repeat(32)}`,
          createdAt: new Date("2026-12-05T00:00:00Z"),
          milestone: {
            id: MILESTONE_ID,
            onchainMilestoneId: 1n,
            title: "Build Auth API",
            amountUsdcUnits: 1_000_000_000n,
            minFloorBps: 7_000,
            challengeWindowSec: 172_800,
            deadlineAt: new Date("2027-01-01T00:00:00Z"),
            specHash: `0x${"11".repeat(32)}`,
            publicTestsHash: `0x${"22".repeat(32)}`,
            hiddenTestsHash: `0x${"33".repeat(32)}`,
            status: "VERIFYING",
            escrow: {
              id: ESCROW_ID,
              repoFullName: "nexora/demo",
              chainId: 84532,
              developerWallet: "0xcccccccccccccccccccccccccccccccccccccccc",
              client: { walletAddress: CLIENT_USER.walletAddress, githubUsername: "client-dev" },
              developer: null
            }
          }
        };
      })
    },
    dispute: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: DISPUTE_ID,
        ...data
      }))
    }
  };

  return prismaMock as unknown as PrismaClient & typeof prismaMock;
}

describe("NEXORA API routes", () => {
  const appsToClose: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const a = appsToClose.pop();
      await a?.close();
    }
  });

  async function setup(overrides?: { rpcOk?: boolean; dbOk?: boolean }) {
    const prisma = createMockPrisma();
    if (overrides?.dbOk === false) {
      prisma.$queryRaw.mockRejectedValue(new Error("DB down"));
    }

    const privyVerifier: PrivyTokenVerifier = {
      async verifyAuthToken(token: string) {
        if (token === "client-jwt") return { userId: CLIENT_USER.privyDid };
        if (token === "stranger-jwt") return { userId: STRANGER_USER.privyDid };
        throw new Error("Bad token");
      }
    };

    const publicClient: ChainRpcClient = {
      getBlockNumber: overrides?.rpcOk === false
        ? vi.fn().mockRejectedValue(new Error("RPC offline"))
        : vi.fn().mockResolvedValue(123456n),
      getLogs: vi.fn().mockResolvedValue([])
    };

    const { app } = await buildApp({
      env: TEST_ENV,
      prisma,
      logger: createLogger({ level: "silent" }),
      privyVerifier,
      publicClient
    });
    await app.ready();
    appsToClose.push(app);
    return { app, prisma };
  }

  it("GET /health reports 200 when DB and RPC are healthy and 503 when degraded", async () => {
    const { app } = await setup();
    const okRes = await request(app.server).get("/health");
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);
    expect(okRes.body.data.blockchainRpc.blockNumber).toBe("123456");

    const { app: degradedApp } = await setup({ rpcOk: false });
    const failRes = await request(degradedApp.server).get("/health");
    expect(failRes.status).toBe(503);
    expect(failRes.body.success).toBe(false);
  });

  it("POST /api/v1/auth/sync enforces JWT and rejects duplicate wallet binding", async () => {
    const { app } = await setup();

    const unauth = await request(app.server).post("/api/v1/auth/sync").send({});
    expect(unauth.status).toBe(401);

    const conflict = await request(app.server)
      .post("/api/v1/auth/sync")
      .set("Authorization", "Bearer stranger-jwt")
      .send({ walletAddress: CLIENT_USER.walletAddress });
    expect(conflict.status).toBe(409);

    const ok = await request(app.server)
      .post("/api/v1/auth/sync")
      .set("Authorization", "Bearer client-jwt")
      .send({ githubUsername: "client-dev" });
    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data.user.privyDid).toBe(CLIENT_USER.privyDid);
  });

  it("POST /api/v1/escrows encrypts hidden tests, never returns blobs, and enforces authz", async () => {
    const { app } = await setup();

    const payload = {
      repoFullName: "nexora/demo",
      developerWallet: "0xcccccccccccccccccccccccccccccccccccccccc",
      milestones: [
        {
          title: "Build Auth API",
          amountUsdcUnits: "1000000000",
          minFloorBps: 7000,
          challengeWindowSec: 172800,
          deadlineAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
          specContent: "Deliver auth endpoints with tests.",
          publicTestsContent: "def test_health(): assert True",
          hiddenTestsArchiveBase64: Buffer.from("def test_hidden(): assert True").toString("base64"),
          runnerType: "PYTEST",
          weightsBps: { public: 3000, hidden: 7000 }
        }
      ]
    };

    const created = await request(app.server)
      .post("/api/v1/escrows")
      .set("Authorization", "Bearer client-jwt")
      .send(payload);

    expect(created.status).toBe(201);
    expect(created.body.success).toBe(true);
    const bodyText = JSON.stringify(created.body);
    expect(bodyText).not.toContain("encryptedHiddenBlob");
    expect(bodyText).not.toContain("authTag");

    // Non-participant receives 403
    const forbidden = await request(app.server)
      .get(`/api/v1/escrows/${ESCROW_ID}`)
      .set("Authorization", "Bearer stranger-jwt");
    expect(forbidden.status).toBe(403);

    // Client receives 200
    const allowed = await request(app.server)
      .get(`/api/v1/escrows/${ESCROW_ID}`)
      .set("Authorization", "Bearer client-jwt");
    expect(allowed.status).toBe(200);
  });

  it("GET /api/v1/receipts/:runId returns public receipt with BigInt payout preview", async () => {
    const { app } = await setup();

    const res = await request(app.server).get(`/api/v1/receipts/${RUN_ID}`);
    expect(res.status).toBe(200);
    expect(res.body.data.receipt.payoutPreview).toEqual({
      grossDevShare: "800000000",
      platformFee: "12000000",
      netDevPayout: "788000000",
      clientRefund: "200000000"
    });

    const missing = await request(app.server).get(
      "/api/v1/receipts/99999999-9999-4999-8999-999999999999"
    );
    expect(missing.status).toBe(404);
  });

  it("POST /api/v1/disputes/:milestoneId/evidence hashes evidence and restricts access", async () => {
    const { app } = await setup();

    const forbidden = await request(app.server)
      .post(`/api/v1/disputes/${MILESTONE_ID}/evidence`)
      .set("Authorization", "Bearer stranger-jwt")
      .send({ summary: "Attempting unauthorized dispute evidence upload" });
    expect(forbidden.status).toBe(403);

    const created = await request(app.server)
      .post(`/api/v1/disputes/${MILESTONE_ID}/evidence`)
      .set("Authorization", "Bearer client-jwt")
      .send({
        summary: "Test case #4 failed due to missing null check in handler.",
        proposedDevBps: 7500
      });
    expect(created.status).toBe(201);
    expect(created.body.data.dispute.rulingEvidenceHash).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

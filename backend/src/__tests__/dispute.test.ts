import { PassThrough } from "node:stream";
import type { MilestoneStatus, PrismaClient, User } from "@prisma/client";
import request from "supertest";
import type { PublicClient } from "viem";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import type { PrivyTokenVerifier } from "../middleware/auth.js";
import { encryptAes256Gcm, sha256Bytes32 } from "../utils/crypto.js";
import type { AppEnv } from "../utils/env.js";
import { createLogger } from "../utils/logger.js";

const MASTER_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const TEST_ENV: AppEnv = {
  NODE_ENV: "test",
  PORT: 4000,
  FRONTEND_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/nexora",
  VAULT_MASTER_KEY: MASTER_KEY,
  REFEREE_PRIVATE_KEY:
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  REFEREE_CALLBACK_SECRET: "test-callback-secret-123456",
  BASE_RPC_URL: "https://sepolia.base.org",
  CHAIN_ID: 84532,
  ESCROW_CONTRACT_ADDRESS: "0x1111111111111111111111111111111111111111",
  USDC_CONTRACT_ADDRESS: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  PRIVY_APP_ID: "test-privy-app",
  PRIVY_APP_SECRET: "test-privy-secret",
  RUNNER_REPO_OWNER: "Shaurya-dev7",
  RUNNER_REPO_NAME: "NEXORA",
  REFEREE_WORKFLOW_FILE: "nexora-referee.yml",
  BACKEND_PUBLIC_URL: "http://localhost:4000"
};

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ARBITER_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_ID = "33333333-3333-4333-8333-333333333333";
const ESCROW_ID = "44444444-4444-4444-8444-444444444444";
const ACTIVE_MILESTONE_ID = "55555555-5555-4555-8555-555555555555";
const NEGOTIATION_MILESTONE_ID = "66666666-6666-4666-8666-666666666666";

const HIDDEN_TEST_SOURCE = "def test_hidden_arbitration_case(): assert 2 * 21 == 42";

const REGULAR_USER: User = {
  id: USER_ID,
  privyDid: "did:privy:user",
  githubId: "gh-u",
  githubUsername: "regular-user",
  email: "u@nexora.dev",
  walletAddress: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  role: "USER",
  createdAt: new Date("2026-12-01T00:00:00Z")
};

const ARBITER_USER: User = {
  id: ARBITER_ID,
  privyDid: "did:privy:arbiter",
  githubId: "gh-a",
  githubUsername: "arbiter-1",
  email: "arb@nexora.dev",
  walletAddress: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  role: "ARBITER",
  createdAt: new Date("2026-12-01T00:00:00Z")
};

const ADMIN_USER: User = {
  id: ADMIN_ID,
  privyDid: "did:privy:admin",
  githubId: "gh-adm",
  githubUsername: "ops-admin",
  email: "adm@nexora.dev",
  walletAddress: "0xcccccccccccccccccccccccccccccccccccccccc",
  role: "ADMIN",
  createdAt: new Date("2026-12-01T00:00:00Z")
};

describe("Phase 5 Dispute & Arbiter API routes", () => {
  const appsToClose: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      await appsToClose.pop()?.close();
    }
  });

  async function setup() {
    const hiddenBuf = Buffer.from(HIDDEN_TEST_SOURCE, "utf8");
    const hiddenHash = sha256Bytes32(hiddenBuf);
    const encrypted = encryptAes256Gcm(hiddenBuf, MASTER_KEY);

    const logChunks: string[] = [];
    const logStream = new PassThrough();
    logStream.on("data", (c: Buffer) => logChunks.push(c.toString("utf8")));
    const logger = createLogger({ level: "info", destination: logStream });

    const users = new Map<string, User>([
      [REGULAR_USER.privyDid, REGULAR_USER],
      [ARBITER_USER.privyDid, ARBITER_USER],
      [ADMIN_USER.privyDid, ADMIN_USER]
    ]);

    const makeMilestone = (id: string, status: MilestoneStatus) => ({
      id,
      escrowId: ESCROW_ID,
      onchainMilestoneId: 1n,
      title: "Disputed Escrow Milestone",
      amountUsdcUnits: 1_000_000_000n,
      minFloorBps: 7_000,
      challengeWindowSec: 172_800,
      deadlineAt: new Date("2027-01-01T00:00:00Z"),
      specHash: `0x${"11".repeat(32)}`,
      publicTestsHash: `0x${"22".repeat(32)}`,
      hiddenTestsHash: hiddenHash,
      status,
      verifiedScoreBps: 6_500,
      verifiedCommitSha: "a".repeat(40),
      escrow: {
        id: ESCROW_ID,
        clientId: USER_ID,
        developerId: null,
        repoFullName: "Shaurya-dev7/NEXORA",
        chainId: 84532,
        developerWallet: "0xdddddddddddddddddddddddddddddddddddddddd",
        client: { id: USER_ID, githubUsername: "regular-user", walletAddress: REGULAR_USER.walletAddress },
        developer: null
      },
      testVault: {
        runnerType: "PYTEST",
        weightsJson: { public: 3000, hidden: 7000 },
        purgedAt: null
      },
      refereeRuns: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          commitSha: "a".repeat(40),
          prNumber: 9,
          status: "FAILED",
          scoreBps: 6_500,
          sanitizedLog: "1/2 hidden passed",
          createdAt: new Date("2026-12-09T00:00:00Z")
        }
      ],
      disputes: [
        {
          id: "88888888-8888-4888-8888-888888888888",
          layer: "ARBITRATION_ACTIVE",
          proposedDevBps: null,
          proposedBy: null,
          clientStaked: true,
          devStaked: true,
          rulingEvidenceHash: `0x${"ee".repeat(32)}`,
          resolvedAt: null
        }
      ]
    });

    const prismaMock = {
      user: {
        findUnique: vi.fn(async ({ where }: { where: { privyDid?: string } }) =>
          where.privyDid ? users.get(where.privyDid) ?? null : null
        )
      },
      milestone: {
        findMany: vi.fn(async () => [
          makeMilestone(ACTIVE_MILESTONE_ID, "ARBITRATION_ACTIVE"),
          makeMilestone(NEGOTIATION_MILESTONE_ID, "DISPUTED_NEGOTIATION")
        ]),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          if (where.id === ACTIVE_MILESTONE_ID) {
            return makeMilestone(ACTIVE_MILESTONE_ID, "ARBITRATION_ACTIVE");
          }
          if (where.id === NEGOTIATION_MILESTONE_ID) {
            return makeMilestone(NEGOTIATION_MILESTONE_ID, "DISPUTED_NEGOTIATION");
          }
          return null;
        })
      },
      testVault: {
        findUnique: vi.fn(async ({ where }: { where: { milestoneId: string } }) => ({
          id: "99999999-9999-4999-8999-999999999999",
          milestoneId: where.milestoneId,
          runnerType: "PYTEST",
          weightsJson: { public: 3000, hidden: 7000 },
          encryptedHiddenBlob: encrypted.encryptedBlob,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
          purgedAt: null
        }))
      }
    } as unknown as PrismaClient;

    const privyVerifier: PrivyTokenVerifier = {
      async verifyAuthToken(token: string) {
        if (token === "user-jwt") return { userId: REGULAR_USER.privyDid };
        if (token === "arbiter-jwt") return { userId: ARBITER_USER.privyDid };
        if (token === "admin-jwt") return { userId: ADMIN_USER.privyDid };
        throw new Error("Invalid token");
      }
    };

    const { app } = await buildApp({
      env: TEST_ENV,
      prisma: prismaMock,
      logger,
      privyVerifier,
      publicClient: {
        getBlockNumber: async () => 1n,
        getLogs: async () => []
      } as unknown as PublicClient
    });

    await app.ready();
    appsToClose.push(app);
    return { app, logChunks };
  }

  it("restricts GET /api/v1/disputes/arbiter/queue to ARBITER/ADMIN and returns diff URLs", async () => {
    const { app } = await setup();

    const forbidden = await request(app.server)
      .get("/api/v1/disputes/arbiter/queue")
      .set("Authorization", "Bearer user-jwt");
    expect(forbidden.status).toBe(403);

    const ok = await request(app.server)
      .get("/api/v1/disputes/arbiter/queue")
      .set("Authorization", "Bearer arbiter-jwt");
    expect(ok.status).toBe(200);
    expect(ok.body.data.disputes).toHaveLength(2);
    expect(ok.body.data.disputes[0].diffUrl).toBe(
      "https://github.com/Shaurya-dev7/NEXORA/pull/9/files"
    );
  });

  it("restricts vault-source strictly to ARBITER + ARBITRATION_ACTIVE, sets no-store, and logs audit without secret content", async () => {
    const { app, logChunks } = await setup();

    // Regular user & ADMIN forbidden
    const userRes = await request(app.server)
      .get(`/api/v1/disputes/${ACTIVE_MILESTONE_ID}/vault-source`)
      .set("Authorization", "Bearer user-jwt");
    expect(userRes.status).toBe(403);

    const adminRes = await request(app.server)
      .get(`/api/v1/disputes/${ACTIVE_MILESTONE_ID}/vault-source`)
      .set("Authorization", "Bearer admin-jwt");
    expect(adminRes.status).toBe(403);

    // Layer 2 DISPUTED_NEGOTIATION rejected (must be ARBITRATION_ACTIVE only)
    const layer2Res = await request(app.server)
      .get(`/api/v1/disputes/${NEGOTIATION_MILESTONE_ID}/vault-source`)
      .set("Authorization", "Bearer arbiter-jwt");
    expect(layer2Res.status).toBe(400);
    expect(layer2Res.body.error.message).toContain("ARBITRATION_ACTIVE");

    // Layer 4 ARBITRATION_ACTIVE succeeds for ARBITER
    const okRes = await request(app.server)
      .get(`/api/v1/disputes/${ACTIVE_MILESTONE_ID}/vault-source`)
      .set("Authorization", "Bearer arbiter-jwt");

    expect(okRes.status).toBe(200);
    expect(okRes.headers["cache-control"]).toBe("no-store");
    expect(okRes.body.data.vault.hiddenTestsUtf8Preview).toBe(HIDDEN_TEST_SOURCE);

    const logsText = logChunks.join("");
    expect(logsText).toContain("arbiter_vault_inspected");
    expect(logsText).toContain(ARBITER_ID);
    expect(logsText).toContain(ACTIVE_MILESTONE_ID);
    expect(logsText).not.toContain("test_hidden_arbitration_case");
  });
});

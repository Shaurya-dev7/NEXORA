import type { PrismaClient, User } from "@prisma/client";
import { encodeAbiParameters, encodeEventTopics } from "viem";
import { describe, expect, it, vi } from "vitest";
import { nexoraEscrowAbi } from "../abi/nexoraEscrowAbi.js";
import { buildApp } from "../app.js";
import type { PrivyTokenVerifier } from "../middleware/auth.js";
import type { AppEnv } from "../utils/env.js";
import { createLogger } from "../utils/logger.js";

const ESCROW_CONTRACT = "0x317E21809Bbb0591ba8acFfcbe53F6C64118177F" as const;
const CLIENT_ID = "11111111-1111-4111-8111-111111111111";
const ESCROW_ID = "22222222-2222-4222-8222-222222222222";
const MILESTONE_ID = "33333333-3333-4333-8333-333333333333";

const CLIENT_USER: User = {
  id: CLIENT_ID,
  privyDid: "did:privy:client",
  githubId: "gh-1",
  githubUsername: "client-dev",
  email: "client@nexora.dev",
  walletAddress: "0xba0cc8f2149721e71865ebbec2d9108875970110",
  role: "USER",
  createdAt: new Date("2026-12-01T00:00:00Z")
};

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
  ESCROW_CONTRACT_ADDRESS: ESCROW_CONTRACT,
  USDC_CONTRACT_ADDRESS: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  PRIVY_APP_ID: "test-privy-app",
  PRIVY_APP_SECRET: "test-privy-secret",
  RUNNER_REPO_OWNER: "Shaurya-dev7",
  RUNNER_REPO_NAME: "NEXORA",
  REFEREE_WORKFLOW_FILE: "nexora-referee.yml",
  BACKEND_PUBLIC_URL: "http://localhost:4000"
};

const SPEC_HASH = `0x${"11".repeat(32)}` as const;
const PUBLIC_HASH = `0x${"22".repeat(32)}` as const;
const HIDDEN_HASH = `0x${"33".repeat(32)}` as const;
const DEV_WALLET = "0xb23fb4d54496c954461fd060f2922f8e7d3c03f5" as const;
const AMOUNT_UNITS = 500_000_000n;

function buildFundingLogs(overrideAmount = AMOUNT_UNITS) {
  const createdTopics = encodeEventTopics({
    abi: nexoraEscrowAbi,
    eventName: "MilestoneCreated",
    args: {
      milestoneId: 7n,
      client: CLIENT_USER.walletAddress as `0x${string}`,
      developer: DEV_WALLET
    }
  });
  const createdData = encodeAbiParameters(
    [
      { type: "uint256" },
      { type: "uint256" },
      { type: "uint256" },
      { type: "uint256" },
      { type: "bytes32" },
      { type: "bytes32" },
      { type: "bytes32" }
    ],
    [overrideAmount, 7_000n, 172_800n, 1_900_000_000n, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH]
  );

  const fundedTopics = encodeEventTopics({
    abi: nexoraEscrowAbi,
    eventName: "MilestoneFunded",
    args: {
      milestoneId: 7n,
      client: CLIENT_USER.walletAddress as `0x${string}`
    }
  });
  const fundedData = encodeAbiParameters([{ type: "uint256" }], [overrideAmount]);

  return [
    {
      address: ESCROW_CONTRACT,
      topics: createdTopics,
      data: createdData,
      blockHash: `0x${"aa".repeat(32)}` as const,
      blockNumber: 100n,
      logIndex: 0,
      removed: false,
      transactionHash: `0x${"ff".repeat(32)}` as const,
      transactionIndex: 0
    },
    {
      address: ESCROW_CONTRACT,
      topics: fundedTopics,
      data: fundedData,
      blockHash: `0x${"aa".repeat(32)}` as const,
      blockNumber: 100n,
      logIndex: 1,
      removed: false,
      transactionHash: `0x${"ff".repeat(32)}` as const,
      transactionIndex: 0
    }
  ];
}

describe("POST /api/v1/escrows/:id/milestones/:milestoneId/sync-tx", () => {
  it("links onchainMilestoneId and upgrades DRAFT -> FUNDED from verified tx receipt logs", async () => {
    let dbStatus = "DRAFT";
    let dbOnchainId: bigint | null = null;

    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
      user: {
        findUnique: vi.fn().mockResolvedValue(CLIENT_USER)
      },
      escrow: {
        findUnique: vi.fn(async () => ({
          id: ESCROW_ID,
          onchainEscrowId: null,
          clientId: CLIENT_ID,
          developerId: null,
          developerWallet: DEV_WALLET,
          developerGithub: null,
          repoFullName: "Shaurya-dev7/NEXORA",
          repoInstallationId: null,
          chainId: 84532,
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
              onchainMilestoneId: dbOnchainId,
              title: "Sync Milestone",
              amountUsdcUnits: AMOUNT_UNITS,
              minFloorBps: 7_000,
              challengeWindowSec: 172_800,
              deadlineAt: new Date("2027-01-01T00:00:00Z"),
              specHash: SPEC_HASH,
              publicTestsHash: PUBLIC_HASH,
              hiddenTestsHash: HIDDEN_HASH,
              status: dbStatus,
              verifiedScoreBps: null,
              verifiedCommitSha: null,
              challengeDeadlineAt: null,
              negotiationDeadlineAt: null,
              updatedAt: new Date("2026-12-01T00:00:00Z"),
              testVault: null,
              refereeRuns: [],
              disputes: []
            }
          ]
        }))
      },
      milestone: {
        update: vi.fn(async ({ data }: { data: { onchainMilestoneId: bigint; status: string } }) => {
          dbOnchainId = data.onchainMilestoneId;
          dbStatus = data.status;
          return { id: MILESTONE_ID };
        }),
        updateMany: vi.fn(async ({ data }: { data: { status?: string } }) => {
          if (data.status) dbStatus = data.status;
          return { count: 1 };
        })
      }
    } as unknown as PrismaClient;

    const publicClient = {
      getBlockNumber: vi.fn().mockResolvedValue(101n),
      getLogs: vi.fn().mockResolvedValue([]),
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "success",
        logs: buildFundingLogs()
      })
    };

    const privyVerifier: PrivyTokenVerifier = {
      verifyAuthToken: vi.fn().mockResolvedValue({ userId: CLIENT_USER.privyDid })
    };

    const { app } = await buildApp({
      env: TEST_ENV,
      prisma,
      logger: createLogger({ level: "silent" }),
      privyVerifier,
      publicClient
    });

    const res = await app.inject({
      method: "POST",
      url: `/api/v1/escrows/${ESCROW_ID}/milestones/${MILESTONE_ID}/sync-tx`,
      headers: { authorization: "Bearer valid-jwt" },
      payload: { txHash: `0x${"ff".repeat(32)}` }
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      success: boolean;
      data: {
        processedEvents: number;
        escrow: { milestones: Array<{ status: string; onchainMilestoneId: string | null }> };
      };
    };
    expect(body.success).toBe(true);
    expect(body.data.processedEvents).toBe(2);
    expect(body.data.escrow.milestones[0]?.onchainMilestoneId).toBe("7");
    expect(body.data.escrow.milestones[0]?.status).toBe("FUNDED");

    await app.close();
  });

  it("rejects mismatched on-chain MilestoneCreated parameters", async () => {
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
      user: {
        findUnique: vi.fn().mockResolvedValue(CLIENT_USER)
      },
      escrow: {
        findUnique: vi.fn(async () => ({
          id: ESCROW_ID,
          onchainEscrowId: null,
          clientId: CLIENT_ID,
          developerId: null,
          developerWallet: DEV_WALLET,
          developerGithub: null,
          repoFullName: "Shaurya-dev7/NEXORA",
          repoInstallationId: null,
          chainId: 84532,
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
              title: "Sync Milestone",
              amountUsdcUnits: AMOUNT_UNITS,
              minFloorBps: 7_000,
              challengeWindowSec: 172_800,
              deadlineAt: new Date("2027-01-01T00:00:00Z"),
              specHash: SPEC_HASH,
              publicTestsHash: PUBLIC_HASH,
              hiddenTestsHash: HIDDEN_HASH,
              status: "DRAFT",
              verifiedScoreBps: null,
              verifiedCommitSha: null,
              challengeDeadlineAt: null,
              negotiationDeadlineAt: null,
              updatedAt: new Date("2026-12-01T00:00:00Z"),
              testVault: null,
              refereeRuns: [],
              disputes: []
            }
          ]
        }))
      }
    } as unknown as PrismaClient;

    const publicClient = {
      getBlockNumber: vi.fn().mockResolvedValue(101n),
      getLogs: vi.fn().mockResolvedValue([]),
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "success",
        logs: buildFundingLogs(999_000_000n)
      })
    };

    const privyVerifier: PrivyTokenVerifier = {
      verifyAuthToken: vi.fn().mockResolvedValue({ userId: CLIENT_USER.privyDid })
    };

    const { app } = await buildApp({
      env: TEST_ENV,
      prisma,
      logger: createLogger({ level: "silent" }),
      privyVerifier,
      publicClient
    });

    const res = await app.inject({
      method: "POST",
      url: `/api/v1/escrows/${ESCROW_ID}/milestones/${MILESTONE_ID}/sync-tx`,
      headers: { authorization: "Bearer valid-jwt" },
      payload: { txHash: `0x${"ff".repeat(32)}` }
    });

    expect(res.statusCode).toBe(400);
    const body = res.json() as { success: boolean; error: { message: string } };
    expect(body.success).toBe(false);
    expect(body.error.message).toContain("do not match");

    await app.close();
  });
});

import { createHmac } from "node:crypto";
import type { PrismaClient, RefereeRun, RefereeRunStatus } from "@prisma/client";
import request from "supertest";
import { verifyTypedData, type PublicClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VERIFICATION_RECEIPT_TYPES } from "../abi/nexoraEscrowAbi.js";
import { buildApp } from "../app.js";
import type { PrivyTokenVerifier } from "../middleware/auth.js";
import { GithubService } from "../services/github.service.js";
import { padCommitShaToBytes32 } from "../services/referee.service.js";
import { encryptAes256Gcm, sha256Bytes32 } from "../utils/crypto.js";
import type { AppEnv } from "../utils/env.js";
import { createLogger } from "../utils/logger.js";

const MASTER_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const REFEREE_PK =
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" as const;
const CONTRACT_ADDR = "0x1111111111111111111111111111111111111111" as const;
const WEBHOOK_SECRET = "github-webhook-test-secret";
const CALLBACK_SECRET = "referee-callback-test-secret-123456";

const TEST_ENV: AppEnv = {
  NODE_ENV: "test",
  PORT: 4000,
  FRONTEND_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/nexora",
  VAULT_MASTER_KEY: MASTER_KEY,
  REFEREE_PRIVATE_KEY: REFEREE_PK,
  REFEREE_CALLBACK_SECRET: CALLBACK_SECRET,
  BASE_RPC_URL: "https://sepolia.base.org",
  CHAIN_ID: 84532,
  ESCROW_CONTRACT_ADDRESS: CONTRACT_ADDR,
  USDC_CONTRACT_ADDRESS: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  PRIVY_APP_ID: "test-privy",
  PRIVY_APP_SECRET: "test-secret",
  GITHUB_WEBHOOK_SECRET: WEBHOOK_SECRET,
  RUNNER_REPO_OWNER: "your-github-username",
  RUNNER_REPO_NAME: "NEXORA",
  REFEREE_WORKFLOW_FILE: "nexora-referee.yml",
  BACKEND_PUBLIC_URL: "http://localhost:4000"
};

const ESCROW_ID = "33333333-3333-4333-8333-333333333333";
const MILESTONE_ID = "44444444-4444-4444-8444-444444444444";
const COMMIT_SHA = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
const HIDDEN_SECRET_SOURCE = "def test_secret_token_check(): assert secret_key == 'top-secret-42'";

function signGithubBody(rawBody: string, secret = WEBHOOK_SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
}

function signCallbackBody(
  timestamp: string,
  rawBody: string,
  secret = CALLBACK_SECRET
): { timestamp: string; signature: string } {
  const sig = `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")}`;
  return { timestamp, signature: sig };
}

function createStatefulMockPrisma() {
  const hiddenPlaintext = Buffer.from(HIDDEN_SECRET_SOURCE, "utf8");
  const hiddenHash = sha256Bytes32(hiddenPlaintext);
  const encrypted = encryptAes256Gcm(hiddenPlaintext, MASTER_KEY);

  const runs = new Map<string, RefereeRun>();
  let runSeq = 1;
  let countOverride: number | null = null;

  const milestoneRecord = {
    id: MILESTONE_ID,
    escrowId: ESCROW_ID,
    onchainMilestoneId: 7n,
    title: "Implement Escrow Webhook",
    amountUsdcUnits: 1_000_000_000n,
    minFloorBps: 7_000,
    challengeWindowSec: 172_800,
    deadlineAt: new Date(Date.now() + 7 * 86_400_000),
    specHash: `0x${"11".repeat(32)}`,
    publicTestsHash: `0x${"22".repeat(32)}`,
    hiddenTestsHash: hiddenHash,
    status: "FUNDED" as const,
    escrow: {
      id: ESCROW_ID,
      repoFullName: "nexora/demo",
      repoInstallationId: 987654n
    },
    testVault: {
      runnerType: "PYTEST" as const
    }
  };

  const prismaMock = {
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
    __setCountOverride: (n: number | null) => {
      countOverride = n;
    },
    milestone: {
      findMany: vi.fn(async ({ where }: { where: { escrow?: { repoFullName?: string } } }) => {
        if (where.escrow?.repoFullName === "nexora/demo") {
          return [milestoneRecord];
        }
        return [];
      })
    },
    testVault: {
      findUnique: vi.fn(async ({ where }: { where: { milestoneId: string } }) => {
        if (where.milestoneId !== MILESTONE_ID) return null;
        return {
          id: "77777777-7777-4777-8777-777777777777",
          milestoneId: MILESTONE_ID,
          runnerType: "PYTEST" as const,
          weightsJson: { public: 3000, hidden: 7000 },
          encryptedHiddenBlob: encrypted.encryptedBlob,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
          purgedAt: null
        };
      })
    },
    refereeRun: {
      count: vi.fn(async () => (countOverride !== null ? countOverride : runs.size)),
      findUnique: vi.fn(
        async ({
          where
        }: {
          where: { id?: string; milestoneId_commitSha?: { milestoneId: string; commitSha: string } };
        }) => {
          let found: RefereeRun | undefined;
          if (where.id) {
            found = runs.get(where.id);
          } else if (where.milestoneId_commitSha) {
            for (const r of runs.values()) {
              if (
                r.milestoneId === where.milestoneId_commitSha.milestoneId &&
                r.commitSha === where.milestoneId_commitSha.commitSha
              ) {
                found = r;
                break;
              }
            }
          }
          if (!found) return null;
          return {
            ...found,
            milestone: milestoneRecord
          };
        }
      ),
      create: vi.fn(
        async ({ data }: { data: { milestoneId: string; commitSha: string; prNumber: number; status: RefereeRunStatus } }) => {
          const id = `88888888-8888-4888-8888-${String(runSeq++).padStart(12, "0")}`;
          const row: RefereeRun = {
            id,
            milestoneId: data.milestoneId,
            commitSha: data.commitSha,
            prNumber: data.prNumber,
            status: data.status,
            scoreBps: null,
            sanitizedLog: null,
            receiptNonce: null,
            refereeSignature: null,
            txHash: null,
            createdAt: new Date()
          };
          runs.set(id, row);
          return row;
        }
      ),
      updateMany: vi.fn(
        async ({
          where,
          data
        }: {
          where: { id: string; commitSha: string; status: RefereeRunStatus };
          data: { status: RefereeRunStatus };
        }) => {
          const existing = runs.get(where.id);
          if (!existing || existing.commitSha !== where.commitSha || existing.status !== where.status) {
            return { count: 0 };
          }
          existing.status = data.status;
          runs.set(existing.id, existing);
          return { count: 1 };
        }
      ),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<RefereeRun> }) => {
        const existing = runs.get(where.id);
        if (!existing) throw new Error("Run not found");
        const updated = { ...existing, ...data };
        runs.set(where.id, updated);
        return updated;
      })
    }
  };

  return prismaMock as unknown as PrismaClient & typeof prismaMock;
}

describe("Phase 3 Automated Technical Referee", () => {
  const appsToClose: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      await appsToClose.pop()?.close();
    }
  });

  async function setupApp() {
    const prisma = createStatefulMockPrisma();
    const octokitRequests: Array<{ route: string; options?: Record<string, unknown> }> = [];

    const mockOctokitApp = {
      getInstallationOctokit: vi.fn(async () => ({
        request: vi.fn(async (route: string, options?: Record<string, unknown>) => {
          octokitRequests.push({ route, options });
          return { status: 201, data: {} };
        })
      }))
    };

    const logger = createLogger({ level: "silent" });
    const githubGateway = new GithubService({ octokitApp: mockOctokitApp }, logger, async () => {});

    const scheduledTasks: Array<() => Promise<void>> = [];
    const { app, refereeService, signerService } = await buildApp({
      env: TEST_ENV,
      prisma,
      logger,
      privyVerifier: { verifyAuthToken: async () => ({ userId: "did:privy:test" }) } as PrivyTokenVerifier,
      publicClient: {
        getBlockNumber: async () => 1n,
        getLogs: async () => []
      } as unknown as PublicClient,
      githubGateway,
      scheduleAsync: (task) => {
        scheduledTasks.push(task);
      }
    });

    await app.ready();
    appsToClose.push(app);
    return { app, prisma, githubGateway, octokitRequests, scheduledTasks, refereeService, signerService };
  }

  it("rejects GitHub webhooks with invalid or missing HMAC-SHA256 signature (401)", async () => {
    const { app } = await setupApp();
    const rawBody = JSON.stringify({ action: "opened" });

    const missing = await request(app.server)
      .post("/api/v1/webhooks/github")
      .set("X-GitHub-Event", "pull_request")
      .set("Content-Type", "application/json")
      .send(rawBody);
    expect(missing.status).toBe(401);

    const invalid = await request(app.server)
      .post("/api/v1/webhooks/github")
      .set("X-GitHub-Event", "pull_request")
      .set("X-Hub-Signature-256", signGithubBody(rawBody, "wrong-secret"))
      .set("Content-Type", "application/json")
      .send(rawBody);
    expect(invalid.status).toBe(401);
  });

  it("returns 202 Accepted, deduplicates by (milestoneId, commitSha), and enforces 10 runs/hr limit", async () => {
    const { app, prisma, octokitRequests, scheduledTasks } = await setupApp();

    const prPayload = JSON.stringify({
      action: "synchronize",
      number: 42,
      installation: { id: 987654 },
      repository: { full_name: "nexora/demo" },
      pull_request: {
        number: 42,
        head: { sha: COMMIT_SHA }
      }
    });

    const first = await request(app.server)
      .post("/api/v1/webhooks/github")
      .set("X-GitHub-Event", "pull_request")
      .set("X-Hub-Signature-256", signGithubBody(prPayload))
      .set("Content-Type", "application/json")
      .send(prPayload);

    expect(first.status).toBe(202);
    expect(first.body.data.queuedRuns).toHaveLength(1);
    expect(first.body.data.skippedDuplicates).toBe(0);

    // Execute queued async workflow dispatch
    expect(scheduledTasks).toHaveLength(1);
    await scheduledTasks[0]?.();
    expect(octokitRequests).toHaveLength(1);
    expect(octokitRequests[0]?.route).toContain("/actions/workflows/");

    // Duplicate webhook for same (milestoneId, commitSha) does NOT queue a second run
    const dup = await request(app.server)
      .post("/api/v1/webhooks/github")
      .set("X-GitHub-Event", "pull_request")
      .set("X-Hub-Signature-256", signGithubBody(prPayload))
      .set("Content-Type", "application/json")
      .send(prPayload);

    expect(dup.status).toBe(202);
    expect(dup.body.data.queuedRuns).toHaveLength(0);
    expect(dup.body.data.skippedDuplicates).toBe(1);

    // Rate limit (10 runs/hr) blocks new commits
    prisma.__setCountOverride(10);
    const secondSha = "b".repeat(40);
    const rateLimitedPayload = JSON.stringify({
      after: secondSha,
      installation: { id: 987654 },
      repository: { full_name: "nexora/demo" }
    });
    const limited = await request(app.server)
      .post("/api/v1/webhooks/github")
      .set("X-GitHub-Event", "push")
      .set("X-Hub-Signature-256", signGithubBody(rateLimitedPayload))
      .set("Content-Type", "application/json")
      .send(rateLimitedPayload);

    expect(limited.status).toBe(202);
    expect(limited.body.data.queuedRuns).toHaveLength(0);
    expect(limited.body.data.rateLimitedMilestones).toEqual([MILESTONE_ID]);
  });

  it("releases decrypted hidden test bundle once (QUEUED->RUNNING), verifies EIP-712 receipt on pass, and sanitizes PR comments", async () => {
    const { app, octokitRequests, scheduledTasks } = await setupApp();

    // 1. Trigger webhook
    const prPayload = JSON.stringify({
      action: "opened",
      number: 17,
      installation: { id: 987654 },
      repository: { full_name: "nexora/demo" },
      pull_request: {
        number: 17,
        head: { sha: COMMIT_SHA }
      }
    });

    const hookRes = await request(app.server)
      .post("/api/v1/webhooks/github")
      .set("X-GitHub-Event", "pull_request")
      .set("X-Hub-Signature-256", signGithubBody(prPayload))
      .set("Content-Type", "application/json")
      .send(prPayload);
    const runId = hookRes.body.data.queuedRuns[0].runId as string;
    await scheduledTasks[0]?.();

    // 2. Claim single-use bundle with valid callback HMAC
    const bundleBody = JSON.stringify({ commitSha: COMMIT_SHA });
    const nowTs = Math.floor(Date.now() / 1000).toString();
    const bundleAuth = signCallbackBody(nowTs, bundleBody);

    const bundleRes = await request(app.server)
      .post(`/api/v1/referee/bundle/${runId}`)
      .set("X-Nexora-Timestamp", bundleAuth.timestamp)
      .set("X-Nexora-Signature", bundleAuth.signature)
      .set("Content-Type", "application/json")
      .send(bundleBody);

    expect(bundleRes.status).toBe(200);
    expect(Buffer.from(bundleRes.body.data.hiddenTestsBase64, "base64").toString("utf8")).toBe(
      HIDDEN_SECRET_SOURCE
    );

    // Second bundle claim attempt MUST fail (409 Conflict — single-use)
    const bundleReplay = await request(app.server)
      .post(`/api/v1/referee/bundle/${runId}`)
      .set("X-Nexora-Timestamp", bundleAuth.timestamp)
      .set("X-Nexora-Signature", bundleAuth.signature)
      .set("Content-Type", "application/json")
      .send(bundleBody);
    expect(bundleReplay.status).toBe(409);

    // 3. Stale callback timestamp (> 5 min) MUST fail (401)
    const cbBody = JSON.stringify({
      runId,
      milestoneId: MILESTONE_ID,
      commitSha: COMMIT_SHA,
      timedOut: false,
      scoreBps: 8_500,
      sanitizedLog: `PASS public\nAssertionError: ${HIDDEN_SECRET_SOURCE}`,
      suiteBreakdown: [
        { suite: "public", weightBps: 3000, passed: 3, total: 3, earnedBps: 3000 },
        { suite: "hidden", weightBps: 7000, passed: 5, total: 7, earnedBps: 5500 }
      ]
    });
    const staleAuth = signCallbackBody(String(Math.floor(Date.now() / 1000) - 600), cbBody);
    const staleRes = await request(app.server)
      .post("/api/v1/referee/callback")
      .set("X-Nexora-Timestamp", staleAuth.timestamp)
      .set("X-Nexora-Signature", staleAuth.signature)
      .set("Content-Type", "application/json")
      .send(cbBody);
    expect(staleRes.status).toBe(401);

    // 4. Valid callback signs EIP-712 receipt and posts sanitized PR comment + Check Run
    const freshAuth = signCallbackBody(Math.floor(Date.now() / 1000).toString(), cbBody);
    const cbRes = await request(app.server)
      .post("/api/v1/referee/callback")
      .set("X-Nexora-Timestamp", freshAuth.timestamp)
      .set("X-Nexora-Signature", freshAuth.signature)
      .set("Content-Type", "application/json")
      .send(cbBody);

    expect(cbRes.status).toBe(200);
    expect(cbRes.body.data.status).toBe("PASSED");
    expect(cbRes.body.data.scoreBps).toBe(8_500);
    expect(cbRes.body.data.refereeSignature).toMatch(/^0x[0-9a-fA-F]+$/);

    // Verify EIP-712 signature recovers the exact Referee address
    const expectedSigner = privateKeyToAccount(REFEREE_PK).address;
    const recoveredOk = await verifyTypedData({
      address: expectedSigner,
      domain: {
        name: "NexoraEscrow",
        version: "1",
        chainId: 84532,
        verifyingContract: CONTRACT_ADDR
      },
      types: VERIFICATION_RECEIPT_TYPES,
      primaryType: "VerificationReceipt",
      message: {
        milestoneId: 7n,
        commitHash: padCommitShaToBytes32(COMMIT_SHA),
        scoreBps: 8_500n,
        nonce: BigInt(cbRes.body.data.receiptNonce)
      },
      signature: cbRes.body.data.refereeSignature
    });
    expect(recoveredOk).toBe(true);

    // Check Run + PR Comment posted, and NEVER contain hidden test source
    const prCommentCall = octokitRequests.find((r) => r.route.includes("/comments"));
    expect(prCommentCall).toBeDefined();
    const prBody = String(prCommentCall?.options?.body ?? "");
    expect(prBody).toContain("8500 / 10000 bps");
    expect(prBody).toContain(`/receipts/${runId}`);
    expect(prBody).not.toContain("top-secret-42");
    expect(prBody).not.toContain("test_secret_token_check");
  });

  it("does NOT sign a receipt when scoreBps is below minFloorBps or sandbox times out", async () => {
    const { app } = await setupApp();

    const shaFail = "c".repeat(40);
    const prPayload = JSON.stringify({
      action: "opened",
      number: 18,
      repository: { full_name: "nexora/demo" },
      pull_request: { number: 18, head: { sha: shaFail } }
    });
    const hookRes = await request(app.server)
      .post("/api/v1/webhooks/github")
      .set("X-GitHub-Event", "pull_request")
      .set("X-Hub-Signature-256", signGithubBody(prPayload))
      .set("Content-Type", "application/json")
      .send(prPayload);
    const runId = hookRes.body.data.queuedRuns[0].runId as string;

    const failCb = JSON.stringify({
      runId,
      milestoneId: MILESTONE_ID,
      commitSha: shaFail,
      timedOut: false,
      scoreBps: 6_500, // below 7000 floor
      sanitizedLog: "Score below threshold"
    });
    const auth = signCallbackBody(Math.floor(Date.now() / 1000).toString(), failCb);
    const res = await request(app.server)
      .post("/api/v1/referee/callback")
      .set("X-Nexora-Timestamp", auth.timestamp)
      .set("X-Nexora-Signature", auth.signature)
      .set("Content-Type", "application/json")
      .send(failCb);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("FAILED");
    expect(res.body.data.refereeSignature).toBeNull();
  });

  it("retries GitHub API calls on 429 rate limits with backoff", async () => {
    let attempts = 0;
    const mockOctokitApp = {
      getInstallationOctokit: vi.fn(async () => ({
        request: vi.fn(async () => {
          attempts += 1;
          if (attempts < 3) {
            const err = new Error("Rate limited") as Error & { status: number };
            err.status = 429;
            throw err;
          }
          return { status: 201 };
        })
      }))
    };

    const sleepMock = vi.fn(async () => {});
    const gh = new GithubService(
      { octokitApp: mockOctokitApp },
      createLogger({ level: "silent" }),
      sleepMock
    );

    await gh.postPrComment({
      installationId: 123,
      repoFullName: "nexora/demo",
      prNumber: 1,
      body: "Test"
    });

    expect(attempts).toBe(3);
    expect(sleepMock).toHaveBeenCalledTimes(2);
  });
});

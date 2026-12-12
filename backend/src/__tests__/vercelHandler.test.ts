import { createServer } from "node:http";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
  ESCROW_CONTRACT_ADDRESS: "0x317E21809Bbb0591ba8acFfcbe53F6C64118177F",
  USDC_CONTRACT_ADDRESS: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  PRIVY_APP_ID: "test-privy-app",
  PRIVY_APP_SECRET: "test-privy-secret",
  RUNNER_REPO_OWNER: "Shaurya-dev7",
  RUNNER_REPO_NAME: "NEXORA",
  REFEREE_WORKFLOW_FILE: "nexora-referee.yml",
  BACKEND_PUBLIC_URL: "http://localhost:4000"
};

describe("Vercel default handler export in backend/src/app.ts", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("lazily initializes once on first request, flushes /health, and resets on transient boot error", async () => {
    let getEnvCalls = 0;
    const getEnvMock = vi.fn(() => {
      getEnvCalls += 1;
      if (getEnvCalls === 1) {
        throw new Error("Transient startup env failure");
      }
      return TEST_ENV;
    });

    const prismaStub = {
      $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }])
    } as unknown as PrismaClient;

    vi.doMock("../utils/env.js", () => ({
      getEnv: getEnvMock
    }));
    vi.doMock("../utils/logger.js", () => ({
      createLogger: () => createLogger({ level: "silent" })
    }));
    vi.doMock("../utils/prisma.js", () => ({
      getPrismaClient: () => prismaStub
    }));
    vi.doMock("../middleware/auth.js", async (importOriginal) => {
      const actual = await importOriginal<typeof import("../middleware/auth.js")>();
      return {
        ...actual,
        createPrivyVerifier: () => ({
          verifyAuthToken: vi.fn().mockResolvedValue({ userId: "did:privy:test" })
        })
      };
    });
    vi.doMock("../services/indexer.service.js", async (importOriginal) => {
      const actual = await importOriginal<typeof import("../services/indexer.service.js")>();
      return {
        ...actual,
        createBasePublicClient: () => ({
          getBlockNumber: vi.fn().mockResolvedValue(70_705_181n),
          getLogs: vi.fn().mockResolvedValue([])
        })
      };
    });

    const mod = await import("../app.js");
    // Importing app.ts must not eagerly execute getEnv / buildApp
    expect(getEnvMock).not.toHaveBeenCalled();

    const server = createServer((req, res) => {
      void mod.default(req, res);
    });

    // 1st request simulates transient boot error -> returns 500 JSON & clears cached promise
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failRes = await request(server).get("/health");
    expect(failRes.status).toBe(500);
    expect(failRes.body).toEqual({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Backend initialization failed"
      }
    });
    expect(getEnvMock).toHaveBeenCalledTimes(1);
    consoleSpy.mockRestore();

    // 2nd request retries boot, caches ready Fastify app, and serves /health -> 200
    const okRes1 = await request(server).get("/health");
    expect(okRes1.body).toMatchObject({
      success: true,
      data: {
        status: "ok",
        database: { ok: true },
        blockchainRpc: { ok: true, blockNumber: "70705181" }
      }
    });
    expect(okRes1.status).toBe(200);
    expect(getEnvMock).toHaveBeenCalledTimes(2);

    // 3rd request reuses the cached singleton without calling getEnv again
    const okRes2 = await request(server).get("/health");
    expect(okRes2.status).toBe(200);
    expect(getEnvMock).toHaveBeenCalledTimes(2);

    server.close();
  });
});

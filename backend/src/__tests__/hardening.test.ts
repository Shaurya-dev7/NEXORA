import { PassThrough } from "node:stream";
import type { PrismaClient } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import type { PrivyTokenVerifier } from "../middleware/auth.js";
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

function createStubDeps(overrides?: {
  dbError?: Error;
  rpcError?: Error;
  findUniqueError?: Error;
}) {
  const prisma = {
    $queryRaw: overrides?.dbError
      ? vi.fn().mockRejectedValue(overrides.dbError)
      : vi.fn().mockResolvedValue([{ "?column?": 1 }]),
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      update: vi.fn()
    },
    escrow: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null)
    },
    milestone: {
      findUnique: vi.fn().mockResolvedValue(null)
    },
    refereeRun: {
      findUnique: overrides?.findUniqueError
        ? vi.fn().mockRejectedValue(overrides.findUniqueError)
        : vi.fn().mockResolvedValue(null)
    },
    hiddenTestVault: {
      findUnique: vi.fn().mockResolvedValue(null)
    },
    disputeProposal: {
      findMany: vi.fn().mockResolvedValue([])
    },
    arbitrationCase: {
      findUnique: vi.fn().mockResolvedValue(null)
    }
  } as unknown as PrismaClient;

  const publicClient = {
    getBlockNumber: overrides?.rpcError
      ? vi.fn().mockRejectedValue(overrides.rpcError)
      : vi.fn().mockResolvedValue(22_000_000n),
    getLogs: vi.fn().mockResolvedValue([])
  };

  const privyVerifier: PrivyTokenVerifier = {
    verifyAuthToken: vi.fn().mockResolvedValue({ userId: "did:privy:test" })
  };

  return {
    env: TEST_ENV,
    prisma,
    logger: createLogger({ level: "silent" }),
    privyVerifier,
    publicClient
  };
}

describe("Phase 6 Backend Security & Observability Hardening", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it("sets Helmet security headers and strictly enforces the CORS origin whitelist", async () => {
    const { app } = await buildApp(createStubDeps());

    const allowed = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "http://localhost:3000" }
    });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.headers["x-content-type-options"]).toBe("nosniff");
    expect(allowed.headers["x-frame-options"]).toBeDefined();
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

    const disallowed = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "https://evil-attacker.example" }
    });
    expect(disallowed.headers["access-control-allow-origin"]).toBeUndefined();

    await app.close();
  });

  it("returns the standard API error envelope on HTTP 429 rate-limit exhaustion", async () => {
    const { app } = await buildApp(createStubDeps());

    let rateLimitedResponse = null;
    for (let i = 0; i < 105; i++) {
      const res = await app.inject({
        method: "GET",
        url: "/health"
      });
      if (res.statusCode === 429) {
        rateLimitedResponse = res;
        break;
      }
    }

    expect(rateLimitedResponse).not.toBeNull();
    const body = rateLimitedResponse!.json() as {
      success: boolean;
      error: { code: string; message: string };
      meta: { requestId: string };
    };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(body.error.message.length).toBeGreaterThan(0);
    expect(typeof body.meta.requestId).toBe("string");

    await app.close();
  });

  it("hides stack traces and internal error details when NODE_ENV=production", async () => {
    process.env.NODE_ENV = "production";
    const { app } = await buildApp(
      createStubDeps({
        findUniqueError: new Error("pg_sensitive_connection_string_password_leak")
      })
    );

    const res = await app.inject({
      method: "GET",
      url: "/api/v1/receipts/55555555-5555-4555-8555-555555555555"
    });

    expect(res.statusCode).toBe(500);
    const body = res.json() as {
      success: boolean;
      error: { code: string; message: string };
      stack?: string;
    };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(body.error.message).toBe("An unexpected internal error occurred");
    expect(body.stack).toBeUndefined();
    expect(res.body).not.toContain("pg_sensitive_connection_string_password_leak");

    await app.close();
  });

  it("redacts secrets and hidden test payloads from Pino logs", () => {
    const chunks: string[] = [];
    const stream = new PassThrough();
    stream.on("data", (chunk: Buffer) => {
      chunks.push(chunk.toString("utf8"));
    });

    const logger = createLogger({ level: "info", destination: stream });
    logger.info(
      {
        VAULT_MASTER_KEY: "super-secret-master-key",
        REFEREE_PRIVATE_KEY: "0xdeadbeefsecretprivatekey",
        REFEREE_CALLBACK_SECRET: "secret-callback",
        PRIVY_APP_SECRET: "secret-privy",
        hiddenTestsArchiveBase64: "c2VjcmV0LWhpZGRlbi10ZXN0cw==",
        encryptedHiddenBlob: Buffer.from("secret-blob"),
        req: {
          headers: {
            authorization: "Bearer top-secret-jwt",
            cookie: "session=secret-cookie"
          }
        },
        safeField: "visible-value"
      },
      "audit test"
    );

    const output = chunks.join("");
    expect(output).toContain("visible-value");
    expect(output).toContain("[REDACTED]");
    expect(output).not.toContain("super-secret-master-key");
    expect(output).not.toContain("0xdeadbeefsecretprivatekey");
    expect(output).not.toContain("secret-callback");
    expect(output).not.toContain("secret-privy");
    expect(output).not.toContain("c2VjcmV0LWhpZGRlbi10ZXN0cw==");
    expect(output).not.toContain("top-secret-jwt");
    expect(output).not.toContain("secret-cookie");
  });

  it("verifies both PostgreSQL and Base RPC liveness in GET /health", async () => {
    const healthyDeps = createStubDeps();
    const healthyApp = (await buildApp(healthyDeps)).app;
    const okRes = await healthyApp.inject({ method: "GET", url: "/health" });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json()).toMatchObject({
      success: true,
      data: {
        status: "ok",
        database: { ok: true },
        blockchainRpc: { ok: true }
      }
    });
    await healthyApp.close();

    const dbDownApp = (
      await buildApp(createStubDeps({ dbError: new Error("Neon pool offline") }))
    ).app;
    const dbDownRes = await dbDownApp.inject({ method: "GET", url: "/health" });
    expect(dbDownRes.statusCode).toBe(503);
    expect(dbDownRes.json()).toMatchObject({
      success: false,
      data: {
        status: "degraded",
        database: { ok: false, error: "Neon pool offline" },
        blockchainRpc: { ok: true }
      }
    });
    await dbDownApp.close();

    const rpcDownApp = (
      await buildApp(createStubDeps({ rpcError: new Error("Base RPC timeout") }))
    ).app;
    const rpcDownRes = await rpcDownApp.inject({ method: "GET", url: "/health" });
    expect(rpcDownRes.statusCode).toBe(503);
    expect(rpcDownRes.json()).toMatchObject({
      success: false,
      data: {
        status: "degraded",
        database: { ok: true },
        blockchainRpc: { ok: false }
      }
    });
    await rpcDownApp.close();
  });
});

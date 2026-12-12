import { existsSync } from "node:fs";
import { resolve } from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

const hex32BytesRegex = /^(0x)?[0-9a-fA-F]{64}$/;
const evmPrivateKeyRegex = /^0x[0-9a-fA-F]{64}$/;
const evmAddressRegex = /^0x[0-9a-fA-F]{40}$/;

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().optional(),
  VAULT_MASTER_KEY: z
    .string()
    .regex(hex32BytesRegex, "VAULT_MASTER_KEY must be a 32-byte hex string"),
  REFEREE_PRIVATE_KEY: z
    .string()
    .regex(evmPrivateKeyRegex, "REFEREE_PRIVATE_KEY must be a 0x-prefixed 32-byte hex private key"),
  REFEREE_CALLBACK_SECRET: z.string().min(16, "REFEREE_CALLBACK_SECRET must be at least 16 chars"),
  BASE_RPC_URL: z.string().url("BASE_RPC_URL must be a valid URL"),
  BASE_FALLBACK_RPC_URL: z.string().url().optional(),
  CHAIN_ID: z.coerce.number().int().positive().default(84532),
  ESCROW_CONTRACT_ADDRESS: z
    .string()
    .regex(evmAddressRegex, "ESCROW_CONTRACT_ADDRESS must be a valid EVM address"),
  USDC_CONTRACT_ADDRESS: z
    .string()
    .regex(evmAddressRegex, "USDC_CONTRACT_ADDRESS must be a valid EVM address"),
  PRIVY_APP_ID: z.string().min(1, "PRIVY_APP_ID is required"),
  PRIVY_APP_SECRET: z.string().min(1, "PRIVY_APP_SECRET is required"),
  GITHUB_APP_ID: z.string().optional(),
  GITHUB_PRIVATE_KEY: z.string().optional(),
  GITHUB_WEBHOOK_SECRET: z.string().optional(),
  RUNNER_REPO_OWNER: z.string().default("your-github-username"),
  RUNNER_REPO_NAME: z.string().default("NEXORA"),
  REFEREE_WORKFLOW_FILE: z.string().default("nexora-referee.yml"),
  BACKEND_PUBLIC_URL: z.string().url().default("http://localhost:4000")
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnvFiles(): void {
  const candidates = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../.env")
  ];
  for (const path of candidates) {
    if (existsSync(path)) {
      dotenv.config({ path });
      break;
    }
  }
}

export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  return EnvSchema.parse(rawEnv);
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    loadEnvFiles();
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}

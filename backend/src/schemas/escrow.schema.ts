import { z } from "zod";
import {
  DEFAULT_CHALLENGE_WINDOW_SEC,
  MAX_CHALLENGE_WINDOW_SEC,
  MIN_CHALLENGE_WINDOW_SEC,
  MIN_MILESTONE_AMOUNT
} from "../utils/math.js";
import { evmAddressSchema } from "./auth.schema.js";

export const RunnerTypeSchema = z.enum(["PYTEST", "JEST", "FOUNDRY"]);

export const CreateMilestoneInputSchema = z.object({
  title: z.string().min(3).max(160),
  amountUsdcUnits: z
    .string()
    .regex(/^\d+$/, "amountUsdcUnits must be an integer string in 6-decimal USDC units")
    .refine((v) => BigInt(v) >= MIN_MILESTONE_AMOUNT, {
      message: `amountUsdcUnits must be at least ${MIN_MILESTONE_AMOUNT.toString()} (50 USDC)`
    }),
  minFloorBps: z.number().int().min(5_000).max(10_000),
  challengeWindowSec: z
    .number()
    .int()
    .min(MIN_CHALLENGE_WINDOW_SEC)
    .max(MAX_CHALLENGE_WINDOW_SEC)
    .default(DEFAULT_CHALLENGE_WINDOW_SEC),
  deadlineAt: z
    .string()
    .datetime()
    .refine((iso) => new Date(iso).getTime() > Date.now(), {
      message: "deadlineAt must be in the future"
    }),
  specContent: z.string().min(10).max(500_000),
  publicTestsContent: z.string().min(1).max(1_000_000),
  hiddenTestsArchiveBase64: z.string().min(1),
  runnerType: RunnerTypeSchema,
  weightsBps: z.record(z.string().min(1), z.number().int().min(1).max(10_000))
});

export const CreateEscrowBodySchema = z.object({
  repoFullName: z
    .string()
    .regex(/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/, "repoFullName must be in owner/repo format"),
  repoInstallationId: z.string().regex(/^\d+$/).optional(),
  developerWallet: evmAddressSchema,
  developerGithubUsername: z.string().min(1).max(100).optional(),
  chainId: z.number().int().positive().default(84532),
  milestones: z.array(CreateMilestoneInputSchema).min(1).max(10)
});

export const EscrowIdParamSchema = z.object({
  id: z.string().uuid("Invalid escrow UUID")
});

export const SyncMilestoneTxParamsSchema = z.object({
  id: z.string().uuid("Invalid escrow UUID"),
  milestoneId: z.string().uuid("Invalid milestone UUID")
});

export const SyncMilestoneTxBodySchema = z.object({
  txHash: z
    .string()
    .regex(/^0x[0-9a-fA-F]{64}$/, "txHash must be a 32-byte 0x hex transaction hash")
});

export type CreateMilestoneInput = z.infer<typeof CreateMilestoneInputSchema>;
export type CreateEscrowBody = z.infer<typeof CreateEscrowBodySchema>;
export type EscrowIdParam = z.infer<typeof EscrowIdParamSchema>;
export type SyncMilestoneTxBody = z.infer<typeof SyncMilestoneTxBodySchema>;

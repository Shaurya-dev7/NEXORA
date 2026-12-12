import { z } from "zod";

export const evmAddressSchema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, "Invalid EVM wallet address")
  .transform((val) => val.toLowerCase());

export const AuthSyncBodySchema = z.object({
  githubId: z.string().min(1).optional(),
  githubUsername: z.string().min(1).max(100).optional(),
  email: z.string().email().optional(),
  walletAddress: evmAddressSchema.optional()
});

export type AuthSyncBody = z.infer<typeof AuthSyncBodySchema>;

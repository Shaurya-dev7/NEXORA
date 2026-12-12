import { ValidationError } from "./errors.js";

export const BPS_DENOMINATOR = 10_000n;
export const PLATFORM_FEE_BPS = 150n;
export const MIN_FLOOR_LOWER_BOUND = 5_000n;
export const ARB_DEPOSIT_BPS = 500n;
export const MIN_ARB_DEPOSIT = 25_000_000n;
export const MAX_ARB_DEPOSIT = 250_000_000n;
export const MIN_MILESTONE_AMOUNT = 50_000_000n;

export const DEFAULT_CHALLENGE_WINDOW_SEC = 172_800;
export const MIN_CHALLENGE_WINDOW_SEC = 86_400;
export const MAX_CHALLENGE_WINDOW_SEC = 604_800;
export const MAX_HIDDEN_TESTS_BYTES = 10 * 1024 * 1024; // 10 MB

export interface PayoutBreakdown {
  grossDevShare: bigint;
  platformFee: bigint;
  netDevPayout: bigint;
  clientRefund: bigint;
}

/**
 * Exact integer basis-point payout breakdown matching NexoraEscrow.sol previewPayout.
 */
export function calculatePayout(lockedAmount: bigint, devBps: bigint): PayoutBreakdown {
  if (lockedAmount < 0n) {
    throw new ValidationError("Locked amount must be non-negative");
  }
  if (devBps < 0n || devBps > BPS_DENOMINATOR) {
    throw new ValidationError("Basis points must be between 0 and 10000");
  }

  const grossDevShare = (lockedAmount * devBps) / BPS_DENOMINATOR;
  const platformFee = (grossDevShare * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;
  const netDevPayout = grossDevShare - platformFee;
  const clientRefund = lockedAmount - grossDevShare;

  return { grossDevShare, platformFee, netDevPayout, clientRefund };
}

/**
 * Computes arbitration deposit: clamp(5% of lockedAmount, 25 USDC, 250 USDC).
 */
export function calculateArbitrationDeposit(lockedAmount: bigint): bigint {
  if (lockedAmount < 0n) {
    throw new ValidationError("Locked amount must be non-negative");
  }
  const deposit = (lockedAmount * ARB_DEPOSIT_BPS) / BPS_DENOMINATOR;
  if (deposit < MIN_ARB_DEPOSIT) return MIN_ARB_DEPOSIT;
  if (deposit > MAX_ARB_DEPOSIT) return MAX_ARB_DEPOSIT;
  return deposit;
}

/**
 * Validates that test suite weights are positive integers summing strictly to 10000 bps.
 */
export function assertValidWeightsBps(weights: Record<string, number>): number {
  const entries = Object.entries(weights);
  if (entries.length === 0) {
    throw new ValidationError("Test weights configuration cannot be empty");
  }

  let sum = 0;
  for (const [key, value] of entries) {
    if (!Number.isInteger(value) || value <= 0 || value > Number(BPS_DENOMINATOR)) {
      throw new ValidationError(`Invalid weight for "${key}": must be an integer between 1 and 10000 bps`);
    }
    sum += value;
  }

  if (sum !== Number(BPS_DENOMINATOR)) {
    throw new ValidationError(`Test weights must sum to exactly 10000 bps (received ${sum})`);
  }

  return sum;
}

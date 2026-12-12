export const BPS_DENOMINATOR = 10_000n;
export const PLATFORM_FEE_BPS = 150n;
export const USDC_DECIMALS = 6;
export const USDC_SCALE = 1_000_000n;

export const MIN_MILESTONE_USDC = 50n;
export const MIN_MILESTONE_UNITS = MIN_MILESTONE_USDC * USDC_SCALE;
export const ARB_DEPOSIT_BPS = 500n;
export const MIN_ARB_DEPOSIT_UNITS = 25_000_000n;
export const MAX_ARB_DEPOSIT_UNITS = 250_000_000n;
export const MIN_CHALLENGE_WINDOW_SEC = 86_400; // 24 hours
export const MAX_CHALLENGE_WINDOW_SEC = 604_800; // 7 days
export const DEFAULT_CHALLENGE_WINDOW_SEC = 172_800; // 48 hours
export const MAX_HIDDEN_ARCHIVE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface PayoutPreview {
  grossDevShare: bigint;
  platformFee: bigint;
  netDevPayout: bigint;
  clientRefund: bigint;
}

/**
 * Deterministic BigInt payout preview matching NexoraEscrow.sol previewPayout.
 */
export function previewPayout(lockedAmount: bigint, devBps: bigint): PayoutPreview {
  const grossDevShare = (lockedAmount * devBps) / BPS_DENOMINATOR;
  const platformFee = (grossDevShare * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;
  const netDevPayout = grossDevShare - platformFee;
  const clientRefund = lockedAmount - grossDevShare;
  return { grossDevShare, platformFee, netDevPayout, clientRefund };
}

/**
 * Formats 6-decimal USDC units (BigInt or integer string) without floating-point loss.
 */
export function formatUsdc(units: bigint | string): string {
  const value = typeof units === "string" ? BigInt(units) : units;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / USDC_SCALE;
  const frac = (abs % USDC_SCALE).toString().padStart(USDC_DECIMALS, "0").slice(0, 2);
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${wholeStr}.${frac} USDC`;
}

/**
 * Parses a decimal USDC string (e.g., "1250.50") into exact 6-decimal BigInt units.
 */
export function parseUsdcToUnits(input: string): bigint | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(trimmed)) {
    return null;
  }
  const [wholePart, fracPart = ""] = trimmed.split(".");
  if (!wholePart) return null;
  const paddedFrac = fracPart.padEnd(USDC_DECIMALS, "0");
  return BigInt(wholePart) * USDC_SCALE + BigInt(paddedFrac);
}

export function formatBpsPercent(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = Math.abs(bps % 100)
    .toString()
    .padStart(2, "0");
  return frac === "00" ? `${whole}%` : `${whole}.${frac}%`;
}

export function truncateHex(value: string, head = 6, tail = 4): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

export function baseScanTxUrl(txHash: string, chainId = 84532): string {
  const baseUrl = chainId === 8453 ? "https://basescan.org" : "https://sepolia.basescan.org";
  return `${baseUrl}/tx/${txHash}`;
}

export function baseScanAddressUrl(address: string, chainId = 84532): string {
  const baseUrl = chainId === 8453 ? "https://basescan.org" : "https://sepolia.basescan.org";
  return `${baseUrl}/address/${address}`;
}

/**
 * Computes Layer 3 arbitration stake: clamp(5% of lockedAmount, 25 USDC, 250 USDC).
 */
export function calculateArbitrationDeposit(lockedAmount: bigint): bigint {
  const deposit = (lockedAmount * ARB_DEPOSIT_BPS) / BPS_DENOMINATOR;
  if (deposit < MIN_ARB_DEPOSIT_UNITS) return MIN_ARB_DEPOSIT_UNITS;
  if (deposit > MAX_ARB_DEPOSIT_UNITS) return MAX_ARB_DEPOSIT_UNITS;
  return deposit;
}

/**
 * Formats remaining countdown duration in human-readable HHh MMm SSs or "Expired".
 */
export function formatCountdown(target: number | string, nowMs = Date.now()): string {
  const targetMs = typeof target === "string" ? new Date(target).getTime() : target;
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) return "Expired";

  const days = Math.floor(diffSec / 86_400);
  const hours = Math.floor((diffSec % 86_400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${String(mins).padStart(2, "0")}m`;
  }
  return `${hours}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
}

/**
 * Returns the exact PRD §12.4 arbitration deposit outcome rule for a given developer bps.
 */
export function describeDepositOutcomeRule(devBps: number): string {
  if (devBps > 5_000) {
    return "Developer prevails (>50%): Developer's arbitration deposit is refunded; Client's deposit pays the Arbiters.";
  }
  if (devBps < 5_000) {
    return "Client prevails (<50%): Client's arbitration deposit is refunded; Developer's deposit pays the Arbiters.";
  }
  return "Exact 50/50 tie: Both parties receive 50% of their arbitration deposits back; remaining 50% pays the Arbiters.";
}

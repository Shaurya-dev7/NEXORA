import { BaseError, ContractFunctionRevertedError, decodeErrorResult } from "viem";
import { nexoraEscrowAbi } from "./nexoraEscrowAbi";

const CUSTOM_ERROR_MESSAGES: Record<string, string> = {
  ZeroAddress: "A required wallet or contract address cannot be the zero address.",
  ZeroHash: "Specification and test hashes cannot be empty.",
  InvalidAmount: "Milestone amount must be at least 50.00 USDC.",
  InvalidFloorBps: "Minimum passing floor must be between 50% and 100%.",
  InvalidChallengeWindow: "Challenge window must be between 24 hours and 7 days.",
  InvalidDeadline: "Milestone deadline must be set in the future.",
  InvalidSplitBps: "Proposed split percentages must add up to exactly 100%.",
  SamePartyNotAllowed: "Client and developer wallet addresses cannot be the same.",
  MilestoneNotFound: "This milestone does not exist on-chain yet.",
  InvalidMilestoneStatus: "This action is not allowed in the milestone's current status.",
  InvalidStateForAction: "This action is not valid for the milestone's current state.",
  UnauthorizedCaller: "Your connected wallet is not authorized to perform this action.",
  DeadlineExpired: "The milestone submission deadline has already passed.",
  DeadlineNotReached: "Deadline refund is only available after the milestone deadline passes.",
  ChallengeWindowActive: "The 48-hour challenge window is still active. Wait until it expires or ask the client to approve early.",
  ChallengeWindowExpired: "The challenge window has already expired.",
  ScoreBelowFloor: "The test score did not meet the milestone's minimum passing floor.",
  ScoreOutOfRange: "Score basis points must be between 0 and 10000.",
  NonceAlreadyUsed: "This verification receipt nonce has already been submitted on-chain.",
  InvalidSignature: "The Referee or co-signer cryptographic signature is invalid for this chain/contract.",
  NoActiveSplitProposal: "There is no active mutual split proposal to accept.",
  CannotAcceptOwnProposal: "You cannot accept your own split proposal; wait for the counterparty.",
  DepositWindowExpired: "The 48-hour arbitration deposit window has expired.",
  DepositWindowActive: "The 48-hour arbitration deposit window has not expired yet.",
  AlreadyDeposited: "You have already staked your arbitration deposit.",
  DuplicateArbiter: "Arbiter addresses must be unique.",
  TimelockNotActive: "No timelocked configuration update is currently queued.",
  TimelockNotReady: "The 48-hour governance timelock delay has not elapsed yet.",
  ERC20InsufficientAllowance: "Please approve USDC spending before funding the escrow.",
  ERC20InsufficientBalance: "Insufficient USDC balance in your connected wallet."
};

function mapErrorName(name: string): string | null {
  return CUSTOM_ERROR_MESSAGES[name] ?? null;
}

/**
 * Translates raw EVM / viem / wallet errors into plain-English alerts for users.
 */
export function translateEvmError(err: unknown): string {
  if (!err) return "An unexpected blockchain error occurred.";

  if (err instanceof BaseError) {
    const revertError = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revertError instanceof ContractFunctionRevertedError) {
      const errorName = revertError.data?.errorName;
      if (errorName && CUSTOM_ERROR_MESSAGES[errorName]) {
        return CUSTOM_ERROR_MESSAGES[errorName];
      }
    }
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes("user rejected") || lower.includes("user denied") || lower.includes("rejected the request")) {
    return "Transaction cancelled in your wallet.";
  }
  if (lower.includes("insufficient allowance") || lower.includes("erc20insufficientallowance")) {
    return CUSTOM_ERROR_MESSAGES.ERC20InsufficientAllowance!;
  }
  if (lower.includes("insufficient balance") || lower.includes("erc20insufficientbalance") || lower.includes("transfer amount exceeds balance")) {
    return CUSTOM_ERROR_MESSAGES.ERC20InsufficientBalance!;
  }
  if (lower.includes("insufficient funds for gas")) {
    return "Insufficient Base Sepolia ETH in your wallet to cover transaction gas.";
  }

  // Attempt hex revert data decode if embedded in error message
  const hexMatch = rawMessage.match(/0x[0-9a-fA-F]{8,}/);
  if (hexMatch) {
    try {
      const decoded = decodeErrorResult({
        abi: nexoraEscrowAbi,
        data: hexMatch[0] as `0x${string}`
      });
      const mapped = mapErrorName(decoded.errorName);
      if (mapped) return mapped;
    } catch {
      // fall through to name match
    }
  }

  for (const [name, friendly] of Object.entries(CUSTOM_ERROR_MESSAGES)) {
    if (rawMessage.includes(name)) {
      return friendly;
    }
  }

  return rawMessage.length > 200 ? `${rawMessage.slice(0, 197)}...` : rawMessage;
}

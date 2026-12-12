import type { PrismaClient } from "@prisma/client";
import type { Logger } from "pino";
import {
  createPublicClient,
  decodeEventLog,
  fallback,
  http,
  type Log
} from "viem";
import { base, baseSepolia } from "viem/chains";
import { nexoraEscrowAbi } from "../abi/nexoraEscrowAbi.js";
import type { EscrowRepository } from "../repositories/escrow.repository.js";
import { ValidationError } from "../utils/errors.js";

export interface ChainRpcClient {
  getBlockNumber(): Promise<bigint>;
  getLogs(args: {
    address: `0x${string}`;
    fromBlock: bigint;
    toBlock: bigint;
  }): Promise<Log[]>;
  getTransactionReceipt?(args: {
    hash: `0x${string}`;
  }): Promise<{ status: string; logs: Log[] }>;
}

export interface RpcHealthResult {
  ok: boolean;
  blockNumber?: string;
  error?: string;
}

export function normalizeBytes32ToSha40(bytes32Hex: `0x${string}`): string {
  const hex = bytes32Hex.slice(2).toLowerCase();
  if (hex.startsWith("000000000000000000000000")) {
    return hex.slice(24);
  }
  return hex.slice(0, 40);
}

export function createBasePublicClient(options: {
  chainId: number;
  primaryRpcUrl: string;
  fallbackRpcUrl?: string;
}): ChainRpcClient {
  const chain = options.chainId === base.id ? base : baseSepolia;
  const transports = [
    http(options.primaryRpcUrl, { timeout: 10_000, retryCount: 3 }),
    ...(options.fallbackRpcUrl
      ? [http(options.fallbackRpcUrl, { timeout: 10_000, retryCount: 3 })]
      : [])
  ];

  const client = createPublicClient({
    chain,
    transport: fallback(transports)
  });

  return {
    getBlockNumber: () => client.getBlockNumber(),
    getLogs: (args) => client.getLogs(args),
    getTransactionReceipt: (args) => client.getTransactionReceipt(args)
  };
}

export class IndexerService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly publicClient: ChainRpcClient,
    private readonly contractAddress: `0x${string}`,
    private readonly logger: Logger
  ) {}

  async checkRpcHealth(): Promise<RpcHealthResult> {
    try {
      const blockNumber = await this.publicClient.getBlockNumber();
      return { ok: true, blockNumber: blockNumber.toString() };
    } catch (err) {
      const message = err instanceof Error ? err.message : "RPC unreachable";
      return { ok: false, error: message };
    }
  }

  async syncRange(fromBlock: bigint, toBlock: bigint): Promise<number> {
    if (this.contractAddress === "0x0000000000000000000000000000000000000000") {
      return 0;
    }

    const logs = await this.publicClient.getLogs({
      address: this.contractAddress,
      fromBlock,
      toBlock
    });

    for (const log of logs) {
      await this.processLog(log);
    }

    return logs.length;
  }

  async syncTransactionLogs(
    txHash: `0x${string}`,
    target?: {
      milestoneId: string;
      amountUsdcUnits: bigint;
      developerWallet: string;
      specHash: string;
      publicTestsHash: string;
      hiddenTestsHash: string;
      existingOnchainId: bigint | null;
      escrowRepo: EscrowRepository;
    }
  ): Promise<number> {
    if (this.contractAddress === "0x0000000000000000000000000000000000000000") {
      throw new ValidationError("Escrow contract address is not configured on this server");
    }
    if (!this.publicClient.getTransactionReceipt) {
      throw new ValidationError("Transaction receipt lookup is unavailable on the RPC client");
    }

    let receipt: { status: string; logs: Log[] };
    try {
      receipt = await this.publicClient.getTransactionReceipt({ hash: txHash });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Transaction receipt not found yet";
      throw new ValidationError(`Could not load transaction receipt: ${msg}`);
    }

    if (receipt.status !== "success") {
      throw new ValidationError("Transaction reverted on-chain and cannot be synced");
    }

    const contractLogs = receipt.logs.filter(
      (log) => log.address.toLowerCase() === this.contractAddress.toLowerCase()
    );
    if (contractLogs.length === 0) {
      throw new ValidationError("Transaction contains no NexoraEscrow events");
    }

    for (const log of contractLogs) {
      let decoded;
      try {
        decoded = decodeEventLog({
          abi: nexoraEscrowAbi,
          data: log.data,
          topics: log.topics
        });
      } catch {
        continue;
      }

      if (decoded.eventName === "MilestoneCreated" && target) {
        const args = decoded.args;
        const hashesMatch =
          args.specHash.toLowerCase() === target.specHash.toLowerCase() &&
          args.publicTestsHash.toLowerCase() === target.publicTestsHash.toLowerCase() &&
          args.hiddenTestsHash.toLowerCase() === target.hiddenTestsHash.toLowerCase() &&
          args.developer.toLowerCase() === target.developerWallet.toLowerCase() &&
          args.amount === target.amountUsdcUnits;

        if (!hashesMatch) {
          throw new ValidationError(
            "On-chain MilestoneCreated parameters do not match the drafted milestone"
          );
        }

        await target.escrowRepo.setOnchainMilestoneFunded(target.milestoneId, args.milestoneId);
      }

      await this.processLog(log);
    }

    return contractLogs.length;
  }

  async processLog(log: Log): Promise<void> {
    let decoded;
    try {
      decoded = decodeEventLog({
        abi: nexoraEscrowAbi,
        data: log.data,
        topics: log.topics
      });
    } catch {
      return;
    }

    switch (decoded.eventName) {
      case "MilestoneFunded": {
        const { milestoneId } = decoded.args;
        await this.prisma.milestone.updateMany({
          where: { onchainMilestoneId: milestoneId },
          data: { status: "FUNDED" }
        });
        break;
      }

      case "VerificationSubmitted": {
        const { milestoneId, commitHash, scoreBps, challengeDeadline } = decoded.args;
        const commitSha = normalizeBytes32ToSha40(commitHash);
        await this.prisma.$transaction(async (tx) => {
          await tx.milestone.updateMany({
            where: { onchainMilestoneId: milestoneId },
            data: {
              status: "VERIFYING",
              verifiedScoreBps: Number(scoreBps),
              verifiedCommitSha: commitSha,
              challengeDeadlineAt: new Date(Number(challengeDeadline) * 1000)
            }
          });
          if (log.transactionHash) {
            await tx.refereeRun.updateMany({
              where: {
                milestone: { onchainMilestoneId: milestoneId },
                commitSha
              },
              data: { txHash: log.transactionHash }
            });
          }
        });
        break;
      }

      case "MilestoneCompleted": {
        const { milestoneId } = decoded.args;
        await this.prisma.milestone.updateMany({
          where: { onchainMilestoneId: milestoneId },
          data: { status: "COMPLETED" }
        });
        break;
      }

      case "DeadlineRefunded": {
        const { milestoneId } = decoded.args;
        await this.prisma.milestone.updateMany({
          where: { onchainMilestoneId: milestoneId },
          data: { status: "REFUNDED" }
        });
        break;
      }

      case "ChallengeRaised": {
        const { milestoneId, negotiationDeadline } = decoded.args;
        await this.prisma.$transaction(async (tx) => {
          const milestone = await tx.milestone.findUnique({
            where: { onchainMilestoneId: milestoneId }
          });
          if (!milestone) return;
          await tx.milestone.update({
            where: { id: milestone.id },
            data: {
              status: "DISPUTED_NEGOTIATION",
              negotiationDeadlineAt: new Date(Number(negotiationDeadline) * 1000)
            }
          });
          const existingDispute = await tx.dispute.findFirst({
            where: { milestoneId: milestone.id }
          });
          if (!existingDispute) {
            await tx.dispute.create({
              data: {
                milestoneId: milestone.id,
                layer: "NEGOTIATION"
              }
            });
          }
        });
        break;
      }

      case "SplitProposed": {
        const { milestoneId, devBps } = decoded.args;
        await this.prisma.dispute.updateMany({
          where: { milestone: { onchainMilestoneId: milestoneId }, resolvedAt: null },
          data: { proposedDevBps: Number(devBps) }
        });
        break;
      }

      case "SplitAccepted":
      case "ArbitrationDefaultWin": {
        const { milestoneId } = decoded.args;
        await this.prisma.$transaction(async (tx) => {
          await tx.milestone.updateMany({
            where: { onchainMilestoneId: milestoneId },
            data: { status: "COMPLETED" }
          });
          await tx.dispute.updateMany({
            where: { milestone: { onchainMilestoneId: milestoneId }, resolvedAt: null },
            data: { layer: "RESOLVED", resolvedAt: new Date() }
          });
        });
        break;
      }

      case "ArbitrationEscalated": {
        const { milestoneId, firstDepositor } = decoded.args;
        await this.prisma.$transaction(async (tx) => {
          const milestone = await tx.milestone.findUnique({
            where: { onchainMilestoneId: milestoneId },
            include: { escrow: { include: { client: true } } }
          });
          if (!milestone) return;
          const isClient =
            milestone.escrow.client.walletAddress?.toLowerCase() === firstDepositor.toLowerCase();
          await tx.milestone.update({
            where: { id: milestone.id },
            data: { status: "ARBITRATION_DEPOSIT" }
          });
          await tx.dispute.updateMany({
            where: { milestoneId: milestone.id, resolvedAt: null },
            data: {
              layer: "ARBITRATION_DEPOSIT",
              clientStaked: isClient ? true : undefined,
              devStaked: isClient ? undefined : true
            }
          });
        });
        break;
      }

      case "ArbitrationDepositMatched": {
        const { milestoneId } = decoded.args;
        await this.prisma.$transaction(async (tx) => {
          await tx.milestone.updateMany({
            where: { onchainMilestoneId: milestoneId },
            data: { status: "ARBITRATION_ACTIVE" }
          });
          await tx.dispute.updateMany({
            where: { milestone: { onchainMilestoneId: milestoneId }, resolvedAt: null },
            data: {
              layer: "ARBITRATION_ACTIVE",
              clientStaked: true,
              devStaked: true
            }
          });
        });
        break;
      }

      case "DisputeResolved": {
        const { milestoneId, devBps, rulingEvidenceHash } = decoded.args;
        await this.prisma.$transaction(async (tx) => {
          await tx.milestone.updateMany({
            where: { onchainMilestoneId: milestoneId },
            data: { status: "COMPLETED" }
          });
          await tx.dispute.updateMany({
            where: { milestone: { onchainMilestoneId: milestoneId }, resolvedAt: null },
            data: {
              layer: "RESOLVED",
              proposedDevBps: Number(devBps),
              rulingEvidenceHash,
              resolvedAt: new Date()
            }
          });
        });
        break;
      }

      default:
        this.logger.debug({ eventName: decoded.eventName }, "Ignored non-indexed contract event");
    }
  }
}

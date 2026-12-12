import type { MilestoneStatus, Prisma, PrismaClient, RunnerType } from "@prisma/client";

export interface CreateEscrowTxInput {
  clientId: string;
  developerId: string | null;
  developerWallet: string;
  developerGithub?: string;
  repoFullName: string;
  repoInstallationId?: bigint;
  chainId: number;
  milestones: Array<{
    title: string;
    amountUsdcUnits: bigint;
    minFloorBps: number;
    challengeWindowSec: number;
    deadlineAt: Date;
    specHash: string;
    publicTestsHash: string;
    hiddenTestsHash: string;
    vault: {
      runnerType: RunnerType;
      weightsJson: Prisma.InputJsonValue;
      encryptedHiddenBlob: Buffer;
      iv: Buffer;
      authTag: Buffer;
    };
  }>;
}

const SAFE_ESCROW_INCLUDE = {
  client: {
    select: { id: true, githubUsername: true, walletAddress: true }
  },
  developer: {
    select: { id: true, githubUsername: true, walletAddress: true }
  },
  milestones: {
    orderBy: { deadlineAt: "asc" as const },
    include: {
      testVault: {
        select: {
          id: true,
          runnerType: true,
          weightsJson: true,
          purgedAt: true
          // encryptedHiddenBlob, iv, authTag intentionally omitted
        }
      },
      refereeRuns: {
        orderBy: { createdAt: "desc" as const }
      },
      disputes: true
    }
  }
} satisfies Prisma.EscrowInclude;

export type SafeEscrowWithRelations = Prisma.EscrowGetPayload<{
  include: typeof SAFE_ESCROW_INCLUDE;
}>;

export class EscrowRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createWithMilestonesAndVaults(
    input: CreateEscrowTxInput
  ): Promise<SafeEscrowWithRelations> {
    return this.prisma.$transaction(async (tx) => {
      const escrow = await tx.escrow.create({
        data: {
          clientId: input.clientId,
          developerId: input.developerId,
          developerWallet: input.developerWallet.toLowerCase(),
          developerGithub: input.developerGithub,
          repoFullName: input.repoFullName,
          repoInstallationId: input.repoInstallationId,
          chainId: input.chainId,
          milestones: {
            create: input.milestones.map((m) => ({
              title: m.title,
              amountUsdcUnits: m.amountUsdcUnits,
              minFloorBps: m.minFloorBps,
              challengeWindowSec: m.challengeWindowSec,
              deadlineAt: m.deadlineAt,
              specHash: m.specHash,
              publicTestsHash: m.publicTestsHash,
              hiddenTestsHash: m.hiddenTestsHash,
              testVault: {
                create: {
                  runnerType: m.vault.runnerType,
                  weightsJson: m.vault.weightsJson,
                  encryptedHiddenBlob: m.vault.encryptedHiddenBlob,
                  iv: m.vault.iv,
                  authTag: m.vault.authTag
                }
              }
            }))
          }
        },
        include: SAFE_ESCROW_INCLUDE
      });

      return escrow;
    });
  }

  async findByIdSafe(id: string): Promise<SafeEscrowWithRelations | null> {
    return this.prisma.escrow.findUnique({
      where: { id },
      include: SAFE_ESCROW_INCLUDE
    });
  }

  async listForUser(
    userId: string,
    walletAddress?: string | null
  ): Promise<SafeEscrowWithRelations[]> {
    const normalizedWallet = walletAddress?.trim().toLowerCase();
    return this.prisma.escrow.findMany({
      where: {
        OR: [
          { clientId: userId },
          { developerId: userId },
          ...(normalizedWallet ? [{ developerWallet: normalizedWallet }] : [])
        ]
      },
      orderBy: { createdAt: "desc" },
      include: SAFE_ESCROW_INCLUDE
    });
  }

  async setOnchainMilestoneFunded(milestoneId: string, onchainMilestoneId: bigint) {
    return this.prisma.milestone.update({
      where: { id: milestoneId },
      data: {
        onchainMilestoneId,
        status: "FUNDED"
      }
    });
  }

  async findMilestoneWithEscrow(milestoneId: string) {
    return this.prisma.milestone.findUnique({
      where: { id: milestoneId },
      include: { escrow: true }
    });
  }

  async updateMilestoneStatusByOnchainId(
    onchainMilestoneId: bigint,
    data: {
      status: MilestoneStatus;
      verifiedScoreBps?: number;
      verifiedCommitSha?: string;
      challengeDeadlineAt?: Date;
      negotiationDeadlineAt?: Date;
    }
  ) {
    return this.prisma.milestone.updateMany({
      where: { onchainMilestoneId },
      data
    });
  }
}

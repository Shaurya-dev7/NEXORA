import { Prisma, type PrismaClient, type RefereeRun, type RefereeRunStatus } from "@prisma/client";

export class RefereeRunRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findPublicReceiptById(runId: string) {
    return this.prisma.refereeRun.findUnique({
      where: { id: runId },
      include: {
        milestone: {
          select: {
            id: true,
            onchainMilestoneId: true,
            title: true,
            amountUsdcUnits: true,
            minFloorBps: true,
            challengeWindowSec: true,
            deadlineAt: true,
            specHash: true,
            publicTestsHash: true,
            hiddenTestsHash: true,
            status: true,
            escrow: {
              select: {
                id: true,
                repoFullName: true,
                chainId: true,
                developerWallet: true,
                client: { select: { walletAddress: true, githubUsername: true } },
                developer: { select: { walletAddress: true, githubUsername: true } }
              }
            }
          }
        }
      }
    });
  }

  async findFundedMilestonesByRepo(repoFullName: string) {
    return this.prisma.milestone.findMany({
      where: {
        status: "FUNDED",
        deadlineAt: { gt: new Date() },
        escrow: { repoFullName }
      },
      include: {
        escrow: {
          select: {
            id: true,
            repoFullName: true,
            repoInstallationId: true
          }
        },
        testVault: {
          select: {
            runnerType: true
          }
        }
      }
    });
  }

  async countRunsSince(milestoneId: string, since: Date): Promise<number> {
    return this.prisma.refereeRun.count({
      where: {
        milestoneId,
        createdAt: { gte: since }
      }
    });
  }

  async createQueuedRunIdempotent(input: {
    milestoneId: string;
    commitSha: string;
    prNumber: number;
  }): Promise<{ run: RefereeRun; created: boolean }> {
    const normalizedSha = input.commitSha.toLowerCase();
    const existing = await this.prisma.refereeRun.findUnique({
      where: {
        milestoneId_commitSha: {
          milestoneId: input.milestoneId,
          commitSha: normalizedSha
        }
      }
    });
    if (existing) {
      return { run: existing, created: false };
    }

    try {
      const createdRun = await this.prisma.refereeRun.create({
        data: {
          milestoneId: input.milestoneId,
          commitSha: normalizedSha,
          prNumber: input.prNumber,
          status: "QUEUED"
        }
      });
      return { run: createdRun, created: true };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        const raced = await this.prisma.refereeRun.findUniqueOrThrow({
          where: {
            milestoneId_commitSha: {
              milestoneId: input.milestoneId,
              commitSha: normalizedSha
            }
          }
        });
        return { run: raced, created: false };
      }
      throw err;
    }
  }

  async claimQueuedRunForBundle(runId: string, commitSha: string) {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.refereeRun.updateMany({
        where: {
          id: runId,
          commitSha: commitSha.toLowerCase(),
          status: "QUEUED"
        },
        data: { status: "RUNNING" }
      });

      if (claimed.count === 0) {
        return null;
      }

      return tx.refereeRun.findUnique({
        where: { id: runId },
        include: {
          milestone: {
            select: {
              id: true,
              hiddenTestsHash: true,
              status: true
            }
          }
        }
      });
    });
  }

  async findRunWithMilestoneAndEscrow(runId: string) {
    return this.prisma.refereeRun.findUnique({
      where: { id: runId },
      include: {
        milestone: {
          include: {
            escrow: true
          }
        }
      }
    });
  }

  async finalizeRunResult(input: {
    runId: string;
    status: RefereeRunStatus;
    scoreBps: number;
    sanitizedLog: string;
    receiptNonce?: bigint;
    refereeSignature?: string;
  }) {
    return this.prisma.refereeRun.update({
      where: { id: input.runId },
      data: {
        status: input.status,
        scoreBps: input.scoreBps,
        sanitizedLog: input.sanitizedLog,
        ...(input.receiptNonce !== undefined ? { receiptNonce: input.receiptNonce } : {}),
        ...(input.refereeSignature !== undefined
          ? { refereeSignature: input.refereeSignature }
          : {})
      }
    });
  }
}

import type { Dispute, DisputeLayer, PrismaClient } from "@prisma/client";

export interface UpsertDisputeEvidenceInput {
  milestoneId: string;
  proposedBy: string;
  proposedDevBps?: number;
  rulingEvidenceHash: string;
  layer?: DisputeLayer;
}

export class DisputeRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async recordEvidence(input: UpsertDisputeEvidenceInput): Promise<Dispute> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.dispute.findFirst({
        where: { milestoneId: input.milestoneId },
        orderBy: { id: "desc" }
      });

      if (existing) {
        return tx.dispute.update({
          where: { id: existing.id },
          data: {
            proposedBy: input.proposedBy,
            ...(input.proposedDevBps !== undefined
              ? { proposedDevBps: input.proposedDevBps }
              : {}),
            rulingEvidenceHash: input.rulingEvidenceHash,
            ...(input.layer !== undefined ? { layer: input.layer } : {})
          }
        });
      }

      return tx.dispute.create({
        data: {
          milestoneId: input.milestoneId,
          layer: input.layer ?? "NEGOTIATION",
          proposedBy: input.proposedBy,
          proposedDevBps: input.proposedDevBps,
          rulingEvidenceHash: input.rulingEvidenceHash
        }
      });
    });
  }

  async findDisputedMilestonesForArbiter() {
    return this.prisma.milestone.findMany({
      where: {
        OR: [
          {
            status: {
              in: ["DISPUTED_NEGOTIATION", "ARBITRATION_DEPOSIT", "ARBITRATION_ACTIVE"]
            }
          },
          {
            disputes: { some: {} }
          }
        ]
      },
      orderBy: { updatedAt: "desc" },
      include: {
        escrow: {
          select: {
            id: true,
            repoFullName: true,
            chainId: true,
            developerWallet: true,
            client: { select: { id: true, githubUsername: true, walletAddress: true } },
            developer: { select: { id: true, githubUsername: true, walletAddress: true } }
          }
        },
        testVault: {
          select: {
            id: true,
            runnerType: true,
            weightsJson: true,
            purgedAt: true
          }
        },
        refereeRuns: {
          orderBy: { createdAt: "desc" },
          take: 5
        },
        disputes: true
      }
    });
  }
}

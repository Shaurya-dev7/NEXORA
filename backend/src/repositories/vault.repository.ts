import type { PrismaClient, TestVault } from "@prisma/client";

export class VaultRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Internal-only lookup for Referee execution; never return result directly to HTTP responses.
   */
  async findByMilestoneIdForExecution(milestoneId: string): Promise<TestVault | null> {
    return this.prisma.testVault.findUnique({
      where: { milestoneId }
    });
  }

  async markPurged(milestoneId: string, purgedAt: Date = new Date()): Promise<void> {
    await this.prisma.testVault.update({
      where: { milestoneId },
      data: {
        encryptedHiddenBlob: Buffer.alloc(0),
        purgedAt
      }
    });
  }
}

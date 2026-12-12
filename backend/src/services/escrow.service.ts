import type { User } from "@prisma/client";
import type { Logger } from "pino";
import type { CreateEscrowBody } from "../schemas/escrow.schema.js";
import type { PinDisputeEvidenceBody } from "../schemas/dispute.schema.js";
import type {
  EscrowRepository,
  SafeEscrowWithRelations
} from "../repositories/escrow.repository.js";
import type { UserRepository } from "../repositories/user.repository.js";
import type { RefereeRunRepository } from "../repositories/refereeRun.repository.js";
import type { DisputeRepository } from "../repositories/dispute.repository.js";
import type { VaultRepository } from "../repositories/vault.repository.js";
import type { IndexerService } from "./indexer.service.js";
import type { VaultService } from "./vault.service.js";
import { sha256Bytes32 } from "../utils/crypto.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../utils/errors.js";
import { calculatePayout } from "../utils/math.js";

export function serializeEscrow(escrow: SafeEscrowWithRelations) {
  return {
    id: escrow.id,
    onchainEscrowId: escrow.onchainEscrowId?.toString() ?? null,
    clientId: escrow.clientId,
    developerId: escrow.developerId,
    developerWallet: escrow.developerWallet,
    developerGithub: escrow.developerGithub,
    repoFullName: escrow.repoFullName,
    repoInstallationId: escrow.repoInstallationId?.toString() ?? null,
    chainId: escrow.chainId,
    createdAt: escrow.createdAt.toISOString(),
    client: escrow.client,
    developer: escrow.developer,
    milestones: escrow.milestones.map((m) => ({
      id: m.id,
      escrowId: m.escrowId,
      onchainMilestoneId: m.onchainMilestoneId?.toString() ?? null,
      title: m.title,
      amountUsdcUnits: m.amountUsdcUnits.toString(),
      minFloorBps: m.minFloorBps,
      challengeWindowSec: m.challengeWindowSec,
      deadlineAt: m.deadlineAt.toISOString(),
      specHash: m.specHash,
      publicTestsHash: m.publicTestsHash,
      hiddenTestsHash: m.hiddenTestsHash,
      status: m.status,
      verifiedScoreBps: m.verifiedScoreBps,
      verifiedCommitSha: m.verifiedCommitSha,
      challengeDeadlineAt: m.challengeDeadlineAt?.toISOString() ?? null,
      negotiationDeadlineAt: m.negotiationDeadlineAt?.toISOString() ?? null,
      updatedAt: m.updatedAt.toISOString(),
      testVault: m.testVault
        ? {
            id: m.testVault.id,
            runnerType: m.testVault.runnerType,
            weightsJson: m.testVault.weightsJson,
            purgedAt: m.testVault.purgedAt?.toISOString() ?? null
          }
        : null,
      refereeRuns: m.refereeRuns.map((r) => ({
        id: r.id,
        commitSha: r.commitSha,
        prNumber: r.prNumber,
        status: r.status,
        scoreBps: r.scoreBps,
        sanitizedLog: r.sanitizedLog,
        receiptNonce: r.receiptNonce?.toString() ?? null,
        refereeSignature: r.refereeSignature,
        txHash: r.txHash,
        createdAt: r.createdAt.toISOString()
      })),
      disputes: m.disputes.map((d) => ({
        id: d.id,
        layer: d.layer,
        proposedDevBps: d.proposedDevBps,
        proposedBy: d.proposedBy,
        clientStaked: d.clientStaked,
        devStaked: d.devStaked,
        rulingEvidenceHash: d.rulingEvidenceHash,
        resolvedAt: d.resolvedAt?.toISOString() ?? null
      }))
    }))
  };
}

export class EscrowService {
  constructor(
    private readonly escrowRepo: EscrowRepository,
    private readonly userRepo: UserRepository,
    private readonly refereeRunRepo: RefereeRunRepository,
    private readonly disputeRepo: DisputeRepository,
    private readonly vaultService: VaultService,
    private readonly vaultRepo?: VaultRepository,
    private readonly logger?: Logger,
    private readonly indexerService?: IndexerService
  ) {}

  async createEscrow(clientUser: User, body: CreateEscrowBody) {
    if (
      clientUser.walletAddress &&
      clientUser.walletAddress.toLowerCase() === body.developerWallet.toLowerCase()
    ) {
      throw new ValidationError("Client and developer wallet addresses cannot be identical");
    }

    const developerUser = await this.userRepo.findByWalletAddress(body.developerWallet);

    const preparedMilestones = body.milestones.map((m) => {
      const vault = this.vaultService.prepareMilestoneVault({
        specContent: m.specContent,
        publicTestsContent: m.publicTestsContent,
        hiddenTestsArchiveBase64: m.hiddenTestsArchiveBase64,
        runnerType: m.runnerType,
        weightsBps: m.weightsBps
      });

      return {
        title: m.title,
        amountUsdcUnits: BigInt(m.amountUsdcUnits),
        minFloorBps: m.minFloorBps,
        challengeWindowSec: m.challengeWindowSec,
        deadlineAt: new Date(m.deadlineAt),
        specHash: vault.specHash,
        publicTestsHash: vault.publicTestsHash,
        hiddenTestsHash: vault.hiddenTestsHash,
        vault: {
          runnerType: vault.runnerType,
          weightsJson: vault.weightsBps,
          encryptedHiddenBlob: vault.encryptedHiddenBlob,
          iv: vault.iv,
          authTag: vault.authTag
        }
      };
    });

    const created = await this.escrowRepo.createWithMilestonesAndVaults({
      clientId: clientUser.id,
      developerId: developerUser?.id ?? null,
      developerWallet: body.developerWallet,
      developerGithub: body.developerGithubUsername,
      repoFullName: body.repoFullName,
      repoInstallationId: body.repoInstallationId ? BigInt(body.repoInstallationId) : undefined,
      chainId: body.chainId,
      milestones: preparedMilestones
    });

    return serializeEscrow(created);
  }

  async listEscrows(user: User) {
    const escrows = await this.escrowRepo.listForUser(user.id, user.walletAddress);
    return escrows.map(serializeEscrow);
  }

  async getEscrowById(user: User, escrowId: string) {
    const escrow = await this.escrowRepo.findByIdSafe(escrowId);
    if (!escrow) {
      throw new NotFoundError("Escrow not found");
    }

    const isParticipant =
      escrow.clientId === user.id ||
      escrow.developerId === user.id ||
      (user.walletAddress !== null &&
        user.walletAddress.toLowerCase() === escrow.developerWallet.toLowerCase());
    const isPrivileged = user.role === "ARBITER" || user.role === "ADMIN";

    if (!isParticipant && !isPrivileged) {
      throw new ForbiddenError("You are not authorized to view this escrow");
    }

    return serializeEscrow(escrow);
  }

  async getPublicReceipt(runId: string) {
    const run = await this.refereeRunRepo.findPublicReceiptById(runId);
    if (!run) {
      throw new NotFoundError("Verification receipt not found");
    }

    const scoreBps = run.scoreBps ?? 0;
    const payout = calculatePayout(run.milestone.amountUsdcUnits, BigInt(scoreBps));

    return {
      runId: run.id,
      commitSha: run.commitSha,
      prNumber: run.prNumber,
      status: run.status,
      scoreBps: run.scoreBps,
      sanitizedLog: run.sanitizedLog,
      receiptNonce: run.receiptNonce?.toString() ?? null,
      refereeSignature: run.refereeSignature,
      txHash: run.txHash,
      createdAt: run.createdAt.toISOString(),
      payoutPreview: {
        grossDevShare: payout.grossDevShare.toString(),
        platformFee: payout.platformFee.toString(),
        netDevPayout: payout.netDevPayout.toString(),
        clientRefund: payout.clientRefund.toString()
      },
      milestone: {
        id: run.milestone.id,
        onchainMilestoneId: run.milestone.onchainMilestoneId?.toString() ?? null,
        title: run.milestone.title,
        amountUsdcUnits: run.milestone.amountUsdcUnits.toString(),
        minFloorBps: run.milestone.minFloorBps,
        challengeWindowSec: run.milestone.challengeWindowSec,
        deadlineAt: run.milestone.deadlineAt.toISOString(),
        specHash: run.milestone.specHash,
        publicTestsHash: run.milestone.publicTestsHash,
        hiddenTestsHash: run.milestone.hiddenTestsHash,
        status: run.milestone.status
      },
      escrow: {
        id: run.milestone.escrow.id,
        repoFullName: run.milestone.escrow.repoFullName,
        chainId: run.milestone.escrow.chainId,
        clientWallet: run.milestone.escrow.client.walletAddress,
        developerWallet:
          run.milestone.escrow.developer?.walletAddress ?? run.milestone.escrow.developerWallet
      }
    };
  }

  async pinDisputeEvidence(user: User, milestoneId: string, body: PinDisputeEvidenceBody) {
    const milestone = await this.escrowRepo.findMilestoneWithEscrow(milestoneId);
    if (!milestone) {
      throw new NotFoundError("Milestone not found");
    }

    const isParticipant =
      milestone.escrow.clientId === user.id ||
      milestone.escrow.developerId === user.id ||
      (user.walletAddress !== null &&
        user.walletAddress.toLowerCase() === milestone.escrow.developerWallet.toLowerCase());

    if (!isParticipant && user.role !== "ARBITER") {
      throw new ForbiddenError("Only milestone participants or arbiters can submit dispute evidence");
    }

    const allowedStatuses = new Set([
      "FUNDED",
      "VERIFYING",
      "DISPUTED_NEGOTIATION",
      "ARBITRATION_DEPOSIT",
      "ARBITRATION_ACTIVE"
    ]);
    if (!allowedStatuses.has(milestone.status)) {
      throw new ValidationError(
        `Cannot pin dispute evidence while milestone status is ${milestone.status}`
      );
    }

    const canonicalPayload = JSON.stringify({
      milestoneId,
      submittedBy: user.id,
      summary: body.summary,
      artifactUrls: body.artifactUrls,
      proposedDevBps: body.proposedDevBps ?? null
    });
    const rulingEvidenceHash = sha256Bytes32(canonicalPayload);

    const dispute = await this.disputeRepo.recordEvidence({
      milestoneId,
      proposedBy: user.id,
      proposedDevBps: body.proposedDevBps,
      rulingEvidenceHash
    });

    return {
      id: dispute.id,
      milestoneId: dispute.milestoneId,
      layer: dispute.layer,
      proposedDevBps: dispute.proposedDevBps,
      proposedBy: dispute.proposedBy,
      rulingEvidenceHash: dispute.rulingEvidenceHash
    };
  }

  async listArbiterDisputes(user: User) {
    if (user.role !== "ARBITER" && user.role !== "ADMIN") {
      throw new ForbiddenError("Only Technical Arbiters or Admins can access the dispute queue");
    }

    const milestones = await this.disputeRepo.findDisputedMilestonesForArbiter();
    return milestones.map((m) => {
      const latestRun = m.refereeRuns[0] ?? null;
      const diffUrl = latestRun
        ? latestRun.prNumber > 0
          ? `https://github.com/${m.escrow.repoFullName}/pull/${latestRun.prNumber}/files`
          : `https://github.com/${m.escrow.repoFullName}/commit/${latestRun.commitSha}`
        : `https://github.com/${m.escrow.repoFullName}`;

      return {
        milestoneId: m.id,
        onchainMilestoneId: m.onchainMilestoneId?.toString() ?? null,
        title: m.title,
        status: m.status,
        amountUsdcUnits: m.amountUsdcUnits.toString(),
        minFloorBps: m.minFloorBps,
        specHash: m.specHash,
        publicTestsHash: m.publicTestsHash,
        hiddenTestsHash: m.hiddenTestsHash,
        verifiedScoreBps: m.verifiedScoreBps,
        verifiedCommitSha: m.verifiedCommitSha,
        diffUrl,
        escrow: {
          id: m.escrow.id,
          repoFullName: m.escrow.repoFullName,
          chainId: m.escrow.chainId,
          clientWallet: m.escrow.client.walletAddress,
          developerWallet: m.escrow.developer?.walletAddress ?? m.escrow.developerWallet
        },
        testVault: m.testVault
          ? {
              runnerType: m.testVault.runnerType,
              weightsJson: m.testVault.weightsJson,
              purgedAt: m.testVault.purgedAt?.toISOString() ?? null
            }
          : null,
        refereeRuns: m.refereeRuns.map((r) => ({
          id: r.id,
          commitSha: r.commitSha,
          prNumber: r.prNumber,
          status: r.status,
          scoreBps: r.scoreBps,
          sanitizedLog: r.sanitizedLog,
          createdAt: r.createdAt.toISOString()
        })),
        disputes: m.disputes.map((d) => ({
          id: d.id,
          layer: d.layer,
          proposedDevBps: d.proposedDevBps,
          proposedBy: d.proposedBy,
          clientStaked: d.clientStaked,
          devStaked: d.devStaked,
          rulingEvidenceHash: d.rulingEvidenceHash,
          resolvedAt: d.resolvedAt?.toISOString() ?? null
        }))
      };
    });
  }

  /**
   * Confidential Layer 4 Arbiter-only hidden test inspection.
   * Strictly gated to ARBITER role and ARBITRATION_ACTIVE status; writes audit log without test content.
   */
  async getDisputedVaultSourceForArbiter(user: User, milestoneId: string) {
    if (user.role !== "ARBITER") {
      throw new ForbiddenError("Only Technical Arbiters can inspect disputed hidden tests");
    }
    if (!this.vaultRepo) {
      throw new NotFoundError("Vault repository not configured");
    }

    const milestone = await this.escrowRepo.findMilestoneWithEscrow(milestoneId);
    if (!milestone) {
      throw new NotFoundError("Milestone not found");
    }

    if (milestone.status !== "ARBITRATION_ACTIVE") {
      throw new ValidationError(
        `Hidden test inspection is only permitted in ARBITRATION_ACTIVE (current: ${milestone.status})`
      );
    }

    const vault = await this.vaultRepo.findByMilestoneIdForExecution(milestoneId);
    if (!vault) {
      throw new NotFoundError("Test vault not found for milestone");
    }

    const decrypted = this.vaultService.decryptAndVerifyVault(vault, milestone.hiddenTestsHash);

    this.logger?.info(
      {
        event: "arbiter_vault_inspected",
        arbiterId: user.id,
        milestoneId,
        timestamp: new Date().toISOString()
      },
      "Arbiter inspected disputed hidden test vault in ARBITRATION_ACTIVE"
    );

    return {
      milestoneId,
      runnerType: vault.runnerType,
      weightsBps: vault.weightsJson,
      hiddenTestsHash: milestone.hiddenTestsHash,
      hiddenTestsBase64: decrypted.toString("base64"),
      hiddenTestsUtf8Preview: decrypted.toString("utf8")
    };
  }

  async syncMilestoneTransaction(
    user: User,
    escrowId: string,
    milestoneId: string,
    txHash: `0x${string}`
  ) {
    if (!this.indexerService) {
      throw new ValidationError("Chain indexer service is unavailable");
    }

    const escrow = await this.escrowRepo.findByIdSafe(escrowId);
    if (!escrow) {
      throw new NotFoundError("Escrow not found");
    }

    const isParticipant =
      escrow.clientId === user.id ||
      escrow.developerId === user.id ||
      (user.walletAddress !== null &&
        user.walletAddress.toLowerCase() === escrow.developerWallet.toLowerCase());
    const isPrivileged = user.role === "ARBITER" || user.role === "ADMIN";
    if (!isParticipant && !isPrivileged) {
      throw new ForbiddenError("You are not authorized to sync transactions for this escrow");
    }

    const milestone = escrow.milestones.find((m) => m.id === milestoneId);
    if (!milestone) {
      throw new NotFoundError("Milestone not found in escrow");
    }

    const processedEvents = await this.indexerService.syncTransactionLogs(txHash, {
      milestoneId: milestone.id,
      amountUsdcUnits: milestone.amountUsdcUnits,
      developerWallet: escrow.developerWallet,
      specHash: milestone.specHash,
      publicTestsHash: milestone.publicTestsHash,
      hiddenTestsHash: milestone.hiddenTestsHash,
      existingOnchainId: milestone.onchainMilestoneId,
      escrowRepo: this.escrowRepo
    });

    const refreshed = await this.escrowRepo.findByIdSafe(escrowId);
    if (!refreshed) {
      throw new NotFoundError("Escrow not found after sync");
    }

    return {
      processedEvents,
      escrow: serializeEscrow(refreshed)
    };
  }
}

import type { RefereeRunStatus } from "@prisma/client";
import { waitUntil } from "@vercel/functions";
import type { Logger } from "pino";
import type { RefereeRunRepository } from "../repositories/refereeRun.repository.js";
import type { VaultRepository } from "../repositories/vault.repository.js";
import {
  GithubPullRequestEventSchema,
  GithubPushEventSchema,
  type RefereeCallbackBody
} from "../schemas/referee.schema.js";
import { ConflictError, NotFoundError, ValidationError } from "../utils/errors.js";
import type { GithubAppGateway } from "./github.service.js";
import type { SignerService } from "./signer.service.js";
import type { VaultService } from "./vault.service.js";

export const MAX_REFEREE_RUNS_PER_HOUR = 10;

const SUPPORTED_PR_ACTIONS = new Set(["opened", "synchronize", "reopened"]);

const LOG_SCRUB_PATTERNS: RegExp[] = [
  /\/nexora-hidden[^\s]*/gi,
  /hidden[_-]?tests?[^\s]*/gi,
  /\b(VAULT_MASTER_KEY|REFEREE_PRIVATE_KEY|REFEREE_CALLBACK_SECRET|GITHUB_PRIVATE_KEY|DATABASE_URL)\b\s*[:=]\s*[^\s]+/gi,
  /Bearer\s+[A-Za-z0-9._-]+/gi
];

export function padCommitShaToBytes32(commitSha: string): `0x${string}` {
  const normalized = commitSha.toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(normalized)) {
    throw new ValidationError("commitSha must be 40 hex chars");
  }
  return `0x${"0".repeat(24)}${normalized}`;
}

export function scrubHiddenTestText(rawText: string): string {
  return rawText
    .split(/\r?\n/)
    .filter((line) => !/AssertionError|assert\s+|expect\(/i.test(line))
    .map((line) => {
      let cleaned = line;
      for (const pattern of LOG_SCRUB_PATTERNS) {
        cleaned = cleaned.replace(pattern, "[REDACTED]");
      }
      return cleaned;
    })
    .join("\n")
    .trim();
}

export interface RefereeOrchestratorConfig {
  runnerOwner: string;
  runnerRepo: string;
  workflowFile: string;
  frontendUrl: string;
  scheduleAsync?: (task: () => Promise<void>) => void;
}

export class RefereeService {
  private readonly scheduleAsync: (task: () => Promise<void>) => void;

  constructor(
    private readonly refereeRunRepo: RefereeRunRepository,
    private readonly vaultRepo: VaultRepository,
    private readonly vaultService: VaultService,
    private readonly signerService: SignerService,
    private readonly githubGateway: GithubAppGateway,
    private readonly config: RefereeOrchestratorConfig,
    private readonly logger: Logger
  ) {
    this.scheduleAsync =
      config.scheduleAsync ??
      ((task) => {
        if (process.env.VERCEL) {
          waitUntil(task());
          return;
        }
        setImmediate(() => {
          void task();
        });
      });
  }

  /**
   * Parses GitHub PR/push events, enforces idempotency + 10 runs/hr cap,
   * persists QUEUED runs, and dispatches GitHub Actions asynchronously.
   */
  async handleGithubWebhook(eventName: string, payload: unknown): Promise<{
    accepted: boolean;
    ignored?: boolean;
    queuedRuns: Array<{ runId: string; milestoneId: string; commitSha: string }>;
    skippedDuplicates: number;
    rateLimitedMilestones: string[];
  }> {
    let repoFullName: string;
    let commitSha: string;
    let prNumber = 0;
    let webhookInstallationId: number | undefined;

    if (eventName === "pull_request") {
      const parsed = GithubPullRequestEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new ValidationError("Invalid pull_request webhook payload", parsed.error.flatten());
      }
      if (!SUPPORTED_PR_ACTIONS.has(parsed.data.action)) {
        return { accepted: true, ignored: true, queuedRuns: [], skippedDuplicates: 0, rateLimitedMilestones: [] };
      }
      repoFullName = parsed.data.repository.full_name;
      commitSha = parsed.data.pull_request.head.sha.toLowerCase();
      prNumber = parsed.data.pull_request.number;
      webhookInstallationId = parsed.data.installation?.id;
    } else if (eventName === "push") {
      const parsed = GithubPushEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new ValidationError("Invalid push webhook payload", parsed.error.flatten());
      }
      if (parsed.data.after === "0".repeat(40)) {
        return { accepted: true, ignored: true, queuedRuns: [], skippedDuplicates: 0, rateLimitedMilestones: [] };
      }
      repoFullName = parsed.data.repository.full_name;
      commitSha = parsed.data.after.toLowerCase();
      webhookInstallationId = parsed.data.installation?.id;
    } else {
      return { accepted: true, ignored: true, queuedRuns: [], skippedDuplicates: 0, rateLimitedMilestones: [] };
    }

    const activeMilestones = await this.refereeRunRepo.findFundedMilestonesByRepo(repoFullName);
    if (activeMilestones.length === 0) {
      return { accepted: true, ignored: true, queuedRuns: [], skippedDuplicates: 0, rateLimitedMilestones: [] };
    }

    const oneHourAgo = new Date(Date.now() - 3_600_000);
    const queuedRuns: Array<{ runId: string; milestoneId: string; commitSha: string }> = [];
    const rateLimitedMilestones: string[] = [];
    let skippedDuplicates = 0;

    for (const milestone of activeMilestones) {
      const recentCount = await this.refereeRunRepo.countRunsSince(milestone.id, oneHourAgo);
      if (recentCount >= MAX_REFEREE_RUNS_PER_HOUR) {
        rateLimitedMilestones.push(milestone.id);
        this.logger.warn(
          { milestoneId: milestone.id, recentCount },
          "Milestone exceeded hourly Referee sandbox limit (10/hr)"
        );
        continue;
      }

      const { run, created } = await this.refereeRunRepo.createQueuedRunIdempotent({
        milestoneId: milestone.id,
        commitSha,
        prNumber
      });

      if (!created) {
        skippedDuplicates += 1;
        continue;
      }

      queuedRuns.push({
        runId: run.id,
        milestoneId: milestone.id,
        commitSha
      });

      const installationId =
        webhookInstallationId ??
        (milestone.escrow.repoInstallationId ? Number(milestone.escrow.repoInstallationId) : 0);
      const runnerType = milestone.testVault?.runnerType ?? "PYTEST";

      if (installationId > 0) {
        this.scheduleAsync(async () => {
          try {
            await this.githubGateway.dispatchRefereeWorkflow({
              installationId,
              runnerOwner: this.config.runnerOwner,
              runnerRepo: this.config.runnerRepo,
              workflowFile: this.config.workflowFile,
              inputs: {
                run_id: run.id,
                milestone_id: milestone.id,
                repo_full_name: repoFullName,
                commit_sha: commitSha,
                runner_type: runnerType
              }
            });
          } catch (err) {
            this.logger.error(
              { runId: run.id, milestoneId: milestone.id, err },
              "Failed to dispatch GitHub Actions referee workflow"
            );
          }
        });
      }
    }

    return {
      accepted: true,
      queuedRuns,
      skippedDuplicates,
      rateLimitedMilestones
    };
  }

  /**
   * Single-use bundle release: atomically claims QUEUED -> RUNNING and verifies
   * decrypted hidden tests against the pinned on-chain SHA-256 commitment.
   */
  async releaseBundleForRun(runId: string, commitSha: string) {
    const claimed = await this.refereeRunRepo.claimQueuedRunForBundle(runId, commitSha);
    if (!claimed) {
      throw new ConflictError("Referee run is not in QUEUED state or commitSha mismatch");
    }

    if (claimed.milestone.status !== "FUNDED") {
      throw new ConflictError(`Milestone status is ${claimed.milestone.status}, expected FUNDED`);
    }

    const vault = await this.vaultRepo.findByMilestoneIdForExecution(claimed.milestoneId);
    if (!vault) {
      throw new NotFoundError("Test vault not found for milestone");
    }

    const decryptedHidden = this.vaultService.decryptAndVerifyVault(
      vault,
      claimed.milestone.hiddenTestsHash
    );

    return {
      runId: claimed.id,
      milestoneId: claimed.milestoneId,
      runnerType: vault.runnerType,
      weightsBps: vault.weightsJson,
      hiddenTestsBase64: decryptedHidden.toString("base64")
    };
  }

  /**
   * Processes sandbox results, enforces minFloorBps, signs EIP-712 VerificationReceipt
   * strictly inside the backend, and posts a sanitized PR comment / Check Run.
   */
  async handleRefereeCallback(body: RefereeCallbackBody) {
    const existingRun = await this.refereeRunRepo.findRunWithMilestoneAndEscrow(body.runId);
    if (!existingRun) {
      throw new NotFoundError("Referee run not found");
    }
    if (existingRun.milestoneId !== body.milestoneId) {
      throw new ValidationError("Callback milestoneId does not match run");
    }
    if (existingRun.commitSha.toLowerCase() !== body.commitSha.toLowerCase()) {
      throw new ValidationError("Callback commitSha does not match run");
    }
    if (existingRun.status !== "QUEUED" && existingRun.status !== "RUNNING") {
      throw new ConflictError(`Referee run already finalized with status ${existingRun.status}`);
    }

    const sanitizedLog = scrubHiddenTestText(body.sanitizedLog);
    const milestone = existingRun.milestone;

    let finalStatus: RefereeRunStatus;
    if (body.timedOut) {
      finalStatus = "TIMEOUT";
    } else if (body.scoreBps >= milestone.minFloorBps) {
      finalStatus = "PASSED";
    } else {
      finalStatus = "FAILED";
    }

    let receiptNonce: bigint | undefined;
    let refereeSignature: string | undefined;

    if (finalStatus === "PASSED") {
      receiptNonce = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
      const onchainMilestoneId = milestone.onchainMilestoneId ?? 0n;
      refereeSignature = await this.signerService.signVerificationReceipt({
        milestoneId: onchainMilestoneId,
        commitHash: padCommitShaToBytes32(body.commitSha),
        scoreBps: BigInt(body.scoreBps),
        nonce: receiptNonce
      });
    }

    const updated = await this.refereeRunRepo.finalizeRunResult({
      runId: existingRun.id,
      status: finalStatus,
      scoreBps: body.scoreBps,
      sanitizedLog,
      receiptNonce,
      refereeSignature
    });

    const installationId = milestone.escrow.repoInstallationId
      ? Number(milestone.escrow.repoInstallationId)
      : 0;

    if (installationId > 0) {
      const receiptUrl = `${this.config.frontendUrl}/receipts/${existingRun.id}`;
      const conclusion =
        finalStatus === "PASSED"
          ? "success"
          : finalStatus === "TIMEOUT"
            ? "timed_out"
            : "failure";

      const breakdownLines = (body.suiteBreakdown ?? []).map(
        (s) => `| ${s.suite} | ${s.passed}/${s.total} | ${s.earnedBps}/${s.weightBps} bps |`
      );
      const breakdownTable =
        breakdownLines.length > 0
          ? `\n\n| Suite | Passed | Weighted Score |\n| :--- | :---: | :---: |\n${breakdownLines.join("\n")}`
          : "";

      const summaryBody = [
        `### NEXORA Automated Technical Referee — **${finalStatus}**`,
        `- **Commit:** \`${body.commitSha.slice(0, 12)}\``,
        `- **Score:** \`${body.scoreBps} / 10000 bps\` (Minimum Floor: \`${milestone.minFloorBps} bps\`)`,
        `- **Verification Receipt:** [View Tamper-Evident Receipt](${receiptUrl})`,
        breakdownTable
      ]
        .filter(Boolean)
        .join("\n");

      try {
        await this.githubGateway.createCheckRun({
          installationId,
          repoFullName: milestone.escrow.repoFullName,
          headSha: body.commitSha,
          name: "NEXORA Technical Referee",
          conclusion,
          title: `NEXORA Referee: ${finalStatus} (${body.scoreBps} bps)`,
          summary: summaryBody
        });

        if (existingRun.prNumber > 0) {
          await this.githubGateway.postPrComment({
            installationId,
            repoFullName: milestone.escrow.repoFullName,
            prNumber: existingRun.prNumber,
            body: summaryBody
          });
        }
      } catch (err) {
        this.logger.warn(
          { runId: existingRun.id, err },
          "Failed to post GitHub PR status update (receipt saved)"
        );
      }
    }

    return {
      runId: updated.id,
      milestoneId: updated.milestoneId,
      status: updated.status,
      scoreBps: updated.scoreBps,
      receiptNonce: updated.receiptNonce?.toString() ?? null,
      refereeSignature: updated.refereeSignature ?? null
    };
  }
}

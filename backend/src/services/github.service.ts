import { App } from "@octokit/app";
import type { Logger } from "pino";
import { ExternalServiceError } from "../utils/errors.js";

export interface DispatchWorkflowParams {
  installationId: number;
  runnerOwner: string;
  runnerRepo: string;
  workflowFile: string;
  ref?: string;
  inputs: {
    run_id: string;
    milestone_id: string;
    repo_full_name: string;
    commit_sha: string;
    runner_type: string;
  };
}

export interface PostPrCommentParams {
  installationId: number;
  repoFullName: string;
  prNumber: number;
  body: string;
}

export interface CreateCheckRunParams {
  installationId: number;
  repoFullName: string;
  headSha: string;
  name: string;
  conclusion: "success" | "failure" | "timed_out";
  title: string;
  summary: string;
}

export interface GithubAppGateway {
  dispatchRefereeWorkflow(params: DispatchWorkflowParams): Promise<void>;
  postPrComment(params: PostPrCommentParams): Promise<void>;
  createCheckRun(params: CreateCheckRunParams): Promise<void>;
}

interface OctokitLike {
  request(route: string, options?: Record<string, unknown>): Promise<unknown>;
}

interface OctokitAppLike {
  getInstallationOctokit(installationId: number): Promise<OctokitLike>;
}

function splitRepoFullName(fullName: string): { owner: string; repo: string } {
  const [owner, repo] = fullName.split("/");
  if (!owner || !repo) {
    throw new ExternalServiceError(`Invalid repoFullName: ${fullName}`);
  }
  return { owner, repo };
}

function isRetryableGithubStatus(err: unknown): boolean {
  if (typeof err === "object" && err !== null && "status" in err) {
    const status = (err as { status?: unknown }).status;
    return status === 403 || status === 429 || status === 502 || status === 503;
  }
  return false;
}

export class GithubService implements GithubAppGateway {
  private readonly octokitApp: OctokitAppLike | null;

  constructor(
    options: {
      appId?: string;
      privateKey?: string;
      octokitApp?: OctokitAppLike;
    },
    private readonly logger: Logger,
    private readonly sleepFn: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms))
  ) {
    if (options.octokitApp) {
      this.octokitApp = options.octokitApp;
    } else if (options.appId && options.privateKey) {
      const normalizedPem = options.privateKey.replace(/\\n/g, "\n");
      this.octokitApp = new App({
        appId: options.appId,
        privateKey: normalizedPem
      }) as unknown as OctokitAppLike;
    } else {
      this.octokitApp = null;
    }
  }

  private async withRetry<T>(operationName: string, fn: () => Promise<T>): Promise<T> {
    const maxAttempts = 3;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        if (!isRetryableGithubStatus(err) || attempt === maxAttempts) {
          break;
        }
        const delayMs = 250 * 2 ** (attempt - 1);
        this.logger.warn(
          { operationName, attempt, delayMs },
          "Retryable GitHub API rate-limit/transient error"
        );
        await this.sleepFn(delayMs);
      }
    }

    throw new ExternalServiceError(`GitHub API ${operationName} failed`, {
      reason: lastError instanceof Error ? lastError.message : "Unknown error"
    });
  }

  private async getOctokit(installationId: number): Promise<OctokitLike> {
    if (!this.octokitApp) {
      throw new ExternalServiceError("GitHub App credentials are not configured");
    }
    return this.octokitApp.getInstallationOctokit(installationId);
  }

  async dispatchRefereeWorkflow(params: DispatchWorkflowParams): Promise<void> {
    await this.withRetry("dispatchRefereeWorkflow", async () => {
      const octokit = await this.getOctokit(params.installationId);
      await octokit.request(
        "POST /repos/{owner}/{repo}/actions/workflows/{workflow_id}/dispatches",
        {
          owner: params.runnerOwner,
          repo: params.runnerRepo,
          workflow_id: params.workflowFile,
          ref: params.ref ?? "main",
          inputs: params.inputs
        }
      );
    });
  }

  async postPrComment(params: PostPrCommentParams): Promise<void> {
    const { owner, repo } = splitRepoFullName(params.repoFullName);
    await this.withRetry("postPrComment", async () => {
      const octokit = await this.getOctokit(params.installationId);
      await octokit.request("POST /repos/{owner}/{repo}/issues/{issue_number}/comments", {
        owner,
        repo,
        issue_number: params.prNumber,
        body: params.body
      });
    });
  }

  async createCheckRun(params: CreateCheckRunParams): Promise<void> {
    const { owner, repo } = splitRepoFullName(params.repoFullName);
    await this.withRetry("createCheckRun", async () => {
      const octokit = await this.getOctokit(params.installationId);
      await octokit.request("POST /repos/{owner}/{repo}/check-runs", {
        owner,
        repo,
        name: params.name,
        head_sha: params.headSha,
        status: "completed",
        conclusion: params.conclusion,
        output: {
          title: params.title,
          summary: params.summary
        }
      });
    });
  }
}

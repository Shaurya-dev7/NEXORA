export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    requestId: string;
  };
}

export interface UserDto {
  id: string;
  privyDid: string;
  githubId: string | null;
  githubUsername: string | null;
  email: string | null;
  walletAddress: string | null;
  role: "USER" | "ARBITER" | "ADMIN";
  createdAt: string;
}

export type MilestoneStatus =
  | "DRAFT"
  | "FUNDED"
  | "VERIFYING"
  | "DISPUTED_NEGOTIATION"
  | "ARBITRATION_DEPOSIT"
  | "ARBITRATION_ACTIVE"
  | "COMPLETED"
  | "REFUNDED";

export interface RefereeRunDto {
  id: string;
  commitSha: string;
  prNumber: number;
  status: "QUEUED" | "RUNNING" | "PASSED" | "FAILED" | "TIMEOUT";
  scoreBps: number | null;
  sanitizedLog: string | null;
  receiptNonce: string | null;
  refereeSignature: string | null;
  txHash: string | null;
  createdAt: string;
}

export interface MilestoneDto {
  id: string;
  escrowId: string;
  onchainMilestoneId: string | null;
  title: string;
  amountUsdcUnits: string;
  minFloorBps: number;
  challengeWindowSec: number;
  deadlineAt: string;
  specHash: string;
  publicTestsHash: string;
  hiddenTestsHash: string;
  status: MilestoneStatus;
  verifiedScoreBps: number | null;
  verifiedCommitSha: string | null;
  challengeDeadlineAt: string | null;
  negotiationDeadlineAt: string | null;
  updatedAt: string;
  testVault: {
    id: string;
    runnerType: "PYTEST" | "JEST" | "FOUNDRY";
    weightsJson: Record<string, number>;
    purgedAt: string | null;
  } | null;
  refereeRuns: RefereeRunDto[];
  disputes: Array<{
    id: string;
    layer: string;
    proposedDevBps: number | null;
    proposedBy: string | null;
    clientStaked: boolean;
    devStaked: boolean;
    rulingEvidenceHash: string | null;
    resolvedAt: string | null;
  }>;
}

export interface EscrowDto {
  id: string;
  onchainEscrowId: string | null;
  clientId: string;
  developerId: string | null;
  developerWallet: string;
  developerGithub: string | null;
  repoFullName: string;
  repoInstallationId: string | null;
  chainId: number;
  createdAt: string;
  client: { id: string; githubUsername: string | null; walletAddress: string | null };
  developer: { id: string; githubUsername: string | null; walletAddress: string | null } | null;
  milestones: MilestoneDto[];
}

export interface PublicReceiptDto {
  runId: string;
  commitSha: string;
  prNumber: number;
  status: "QUEUED" | "RUNNING" | "PASSED" | "FAILED" | "TIMEOUT";
  scoreBps: number | null;
  sanitizedLog: string | null;
  receiptNonce: string | null;
  refereeSignature: string | null;
  txHash: string | null;
  createdAt: string;
  payoutPreview: {
    grossDevShare: string;
    platformFee: string;
    netDevPayout: string;
    clientRefund: string;
  };
  milestone: {
    id: string;
    onchainMilestoneId: string | null;
    title: string;
    amountUsdcUnits: string;
    minFloorBps: number;
    challengeWindowSec: number;
    deadlineAt: string;
    specHash: string;
    publicTestsHash: string;
    hiddenTestsHash: string;
    status: MilestoneStatus;
  };
  escrow: {
    id: string;
    repoFullName: string;
    chainId: number;
    clientWallet: string | null;
    developerWallet: string;
  };
}

export interface CreateEscrowPayload {
  repoFullName: string;
  repoInstallationId?: string;
  developerWallet: string;
  developerGithubUsername?: string;
  chainId: number;
  milestones: Array<{
    title: string;
    amountUsdcUnits: string;
    minFloorBps: number;
    challengeWindowSec: number;
    deadlineAt: string;
    specContent: string;
    publicTestsContent: string;
    hiddenTestsArchiveBase64: string;
    runnerType: "PYTEST" | "JEST" | "FOUNDRY";
    weightsBps: Record<string, number>;
  }>;
}

export interface ArbiterQueueItemDto {
  milestoneId: string;
  onchainMilestoneId: string | null;
  title: string;
  status: MilestoneStatus;
  amountUsdcUnits: string;
  minFloorBps: number;
  specHash: string;
  publicTestsHash: string;
  hiddenTestsHash: string;
  verifiedScoreBps: number | null;
  verifiedCommitSha: string | null;
  diffUrl: string;
  escrow: {
    id: string;
    repoFullName: string;
    chainId: number;
    clientWallet: string | null;
    developerWallet: string;
  };
  testVault: {
    runnerType: "PYTEST" | "JEST" | "FOUNDRY";
    weightsJson: Record<string, number>;
    purgedAt: string | null;
  } | null;
  refereeRuns: Array<{
    id: string;
    commitSha: string;
    prNumber: number;
    status: string;
    scoreBps: number | null;
    sanitizedLog: string | null;
    createdAt: string;
  }>;
  disputes: Array<{
    id: string;
    layer: string;
    proposedDevBps: number | null;
    proposedBy: string | null;
    clientStaked: boolean;
    devStaked: boolean;
    rulingEvidenceHash: string | null;
    resolvedAt: string | null;
  }>;
}

export interface ArbiterVaultSourceDto {
  milestoneId: string;
  runnerType: "PYTEST" | "JEST" | "FOUNDRY";
  weightsBps: Record<string, number>;
  hiddenTestsHash: string;
  hiddenTestsBase64: string;
  hiddenTestsUtf8Preview: string;
}

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    cache?: RequestCache;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: options.cache ?? "no-store"
  });

  const json = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !json.success || json.data === undefined) {
    throw new Error(json.error?.message ?? `API request failed (${response.status})`);
  }
  return json.data;
}

export const nexoraApi = {
  syncAuth(
    token: string,
    payload: { githubId?: string; githubUsername?: string; email?: string; walletAddress?: string }
  ) {
    return apiRequest<{ user: UserDto }>("/auth/sync", {
      method: "POST",
      token,
      body: payload
    });
  },

  createEscrow(token: string, payload: CreateEscrowPayload) {
    return apiRequest<{ escrow: EscrowDto }>("/escrows", {
      method: "POST",
      token,
      body: payload
    });
  },

  listEscrows(token: string) {
    return apiRequest<{ escrows: EscrowDto[] }>("/escrows", { token });
  },

  getEscrow(token: string, id: string) {
    return apiRequest<{ escrow: EscrowDto }>(`/escrows/${id}`, { token });
  },

  syncMilestoneTx(
    token: string,
    escrowId: string,
    milestoneId: string,
    payload: { txHash: `0x${string}` }
  ) {
    return apiRequest<{ processedEvents: number; escrow: EscrowDto }>(
      `/escrows/${escrowId}/milestones/${milestoneId}/sync-tx`,
      {
        method: "POST",
        token,
        body: payload
      }
    );
  },

  getPublicReceipt(runId: string) {
    return apiRequest<{ receipt: PublicReceiptDto }>(`/receipts/${runId}`, {
      cache: "no-store"
    });
  },

  pinDisputeEvidence(
    token: string,
    milestoneId: string,
    payload: { summary: string; artifactUrls?: string[]; proposedDevBps?: number }
  ) {
    return apiRequest<{
      dispute: {
        id: string;
        milestoneId: string;
        layer: string;
        proposedDevBps: number | null;
        rulingEvidenceHash: string | null;
      };
    }>(`/disputes/${milestoneId}/evidence`, {
      method: "POST",
      token,
      body: payload
    });
  },

  getArbiterQueue(token: string) {
    return apiRequest<{ disputes: ArbiterQueueItemDto[] }>("/disputes/arbiter/queue", {
      token
    });
  },

  getArbiterVaultSource(token: string, milestoneId: string) {
    return apiRequest<{ vault: ArbiterVaultSourceDto }>(
      `/disputes/${milestoneId}/vault-source`,
      { token, cache: "no-store" }
    );
  }
};

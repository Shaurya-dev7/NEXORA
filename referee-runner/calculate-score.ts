import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const BPS_DENOMINATOR = 10_000n;

export interface SuiteExecutionResult {
  passed: number;
  total: number;
}

export interface SuiteScoreBreakdown {
  suite: string;
  weightBps: number;
  passed: number;
  total: number;
  earnedBps: number;
}

export interface WeightedScoreOutput {
  scoreBps: number;
  passedCount: number;
  totalCount: number;
  breakdown: SuiteScoreBreakdown[];
}

export interface RunnerRawResults {
  timedOut?: boolean;
  suites: Record<string, SuiteExecutionResult>;
  publicSummary?: string;
}

const SECRET_AND_HIDDEN_PATTERNS: RegExp[] = [
  /\/nexora-hidden[^\s]*/gi,
  /hidden[_-]?tests?[^\s]*/gi,
  /\b(VAULT_MASTER_KEY|REFEREE_PRIVATE_KEY|REFEREE_CALLBACK_SECRET|GITHUB_PRIVATE_KEY|DATABASE_URL)\b\s*[:=]\s*[^\s]+/gi,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /0x[0-9a-fA-F]{64}/g
];

/**
 * Computes exact deterministic basis-point score using BigInt floor arithmetic.
 * Zero LLM or probabilistic logic is permitted.
 */
export function computeWeightedScoreBps(
  weightsBps: Record<string, number>,
  suiteResults: Record<string, SuiteExecutionResult>,
  timedOut = false
): WeightedScoreOutput {
  const weightEntries = Object.entries(weightsBps);
  if (weightEntries.length === 0) {
    throw new Error("weightsBps cannot be empty");
  }

  let weightSum = 0;
  for (const [suite, weight] of weightEntries) {
    if (!Number.isInteger(weight) || weight <= 0 || weight > 10_000) {
      throw new Error(`Invalid weight for suite "${suite}": ${weight}`);
    }
    weightSum += weight;
  }
  if (weightSum !== 10_000) {
    throw new Error(`weightsBps must sum to 10000 (got ${weightSum})`);
  }

  if (timedOut) {
    return {
      scoreBps: 0,
      passedCount: 0,
      totalCount: 0,
      breakdown: weightEntries.map(([suite, weightBps]) => ({
        suite,
        weightBps,
        passed: 0,
        total: suiteResults[suite]?.total ?? 0,
        earnedBps: 0
      }))
    };
  }

  let totalScoreBps = 0n;
  let passedCount = 0;
  let totalCount = 0;
  const breakdown: SuiteScoreBreakdown[] = [];

  for (const [suite, weightBps] of weightEntries) {
    const result = suiteResults[suite] ?? { passed: 0, total: 0 };
    const safeTotal = Number.isInteger(result.total) && result.total > 0 ? result.total : 0;
    const safePassed =
      safeTotal > 0 && Number.isInteger(result.passed)
        ? Math.max(0, Math.min(result.passed, safeTotal))
        : 0;

    const earned =
      safeTotal > 0 ? (BigInt(weightBps) * BigInt(safePassed)) / BigInt(safeTotal) : 0n;

    totalScoreBps += earned;
    passedCount += safePassed;
    totalCount += safeTotal;

    breakdown.push({
      suite,
      weightBps,
      passed: safePassed,
      total: safeTotal,
      earnedBps: Number(earned)
    });
  }

  const clampedScore = totalScoreBps > BPS_DENOMINATOR ? BPS_DENOMINATOR : totalScoreBps;
  return {
    scoreBps: Number(clampedScore),
    passedCount,
    totalCount,
    breakdown
  };
}

/**
 * Strips hidden test file paths, assertion details, and secret values from runner output.
 */
export function sanitizeRunnerLog(rawLog: string, maxLength = 4000): string {
  const sanitizedLines = rawLog
    .split(/\r?\n/)
    .filter((line) => !/AssertionError|assert\s+|expect\(/i.test(line))
    .map((line) => {
      let cleaned = line;
      for (const pattern of SECRET_AND_HIDDEN_PATTERNS) {
        cleaned = cleaned.replace(pattern, "[REDACTED]");
      }
      return cleaned;
    });

  const joined = sanitizedLines.join("\n").trim();
  if (joined.length <= maxLength) {
    return joined;
  }
  return `${joined.slice(0, maxLength - 15)}\n...[truncated]`;
}

/**
 * Generates HMAC-SHA256 signature for trusted sandbox -> backend callback authentication.
 */
export function signCallbackPayload(timestamp: string, rawBody: string, secret: string): string {
  const hmac = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return `sha256=${hmac}`;
}

export function formatSanitizedSummary(
  score: WeightedScoreOutput,
  publicSummary: string,
  timedOut: boolean
): string {
  const suiteLines = score.breakdown.map(
    (b) => `- ${b.suite}: ${b.passed}/${b.total} passed (${b.earnedBps}/${b.weightBps} bps)`
  );
  const header = timedOut
    ? "Sandbox execution timed out (600s hard limit)."
    : `Deterministic score: ${score.scoreBps}/10000 bps (${score.passedCount}/${score.totalCount} total checks passed)`;

  const sanitizedPublic = publicSummary ? `\n\nPublic output:\n${sanitizeRunnerLog(publicSummary, 2000)}` : "";
  return `${header}\n${suiteLines.join("\n")}${sanitizedPublic}`;
}

async function runCli(): Promise<void> {
  const resultsPath = process.env.RESULTS_JSON_PATH ?? "results.json";
  const weightsPath = process.env.WEIGHTS_JSON_PATH ?? "weights.json";
  const callbackUrl = process.env.CALLBACK_URL;
  const callbackSecret = process.env.REFEREE_CALLBACK_SECRET;
  const runId = process.env.RUN_ID;
  const milestoneId = process.env.MILESTONE_ID;
  const commitSha = process.env.COMMIT_SHA;

  if (!callbackUrl || !callbackSecret || !runId || !milestoneId || !commitSha) {
    throw new Error("Missing required callback environment variables");
  }

  const rawResults = JSON.parse(readFileSync(resultsPath, "utf8")) as RunnerRawResults;
  const weightsBps = JSON.parse(readFileSync(weightsPath, "utf8")) as Record<string, number>;
  const timedOut = Boolean(rawResults.timedOut);
  const scored = computeWeightedScoreBps(weightsBps, rawResults.suites, timedOut);
  const sanitizedLog = formatSanitizedSummary(
    scored,
    rawResults.publicSummary ?? "",
    timedOut
  );

  const payload = JSON.stringify({
    runId,
    milestoneId,
    commitSha,
    timedOut,
    scoreBps: scored.scoreBps,
    sanitizedLog,
    suiteBreakdown: scored.breakdown
  });

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = signCallbackPayload(timestamp, payload, callbackSecret);

  const response = await fetch(callbackUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Nexora-Timestamp": timestamp,
      "X-Nexora-Signature": signature
    },
    body: payload
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Callback failed (${response.status}): ${text}`);
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && process.argv[1] === currentFile) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}

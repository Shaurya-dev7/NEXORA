"use client";

import Link from "next/link";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useAuthSync } from "@/hooks/useAuthSync";
import { useEscrowFunding } from "@/hooks/useEscrowFunding";
import { nexoraApi, type EscrowDto } from "@/lib/api";
import { NEXT_PUBLIC_CHAIN_ID } from "@/lib/contracts";
import {
  MAX_CHALLENGE_WINDOW_SEC,
  MAX_HIDDEN_ARCHIVE_BYTES,
  MIN_CHALLENGE_WINDOW_SEC,
  MIN_MILESTONE_UNITS,
  parseUsdcToUnits
} from "@/lib/format";
import { FundingStepper } from "./FundingStepper";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function CreateEscrowForm() {
  const { authenticated, login, getAccessToken, authUnavailableMessage } = useAppAuth();
  const { isSyncing, syncError, retrySync, invalidateEscrows } = useAuthSync();
  const funding = useEscrowFunding();

  const [repoFullName, setRepoFullName] = useState("Shaurya-dev7/NEXORA");
  const [developerWallet, setDeveloperWallet] = useState("");
  const [developerGithub, setDeveloperGithub] = useState("");
  const [title, setTitle] = useState("");
  const [amountUsdc, setAmountUsdc] = useState("500");
  const [minFloorBps, setMinFloorBps] = useState(7000);
  const [challengeWindowHours, setChallengeWindowHours] = useState(48);
  const [deadlineDays, setDeadlineDays] = useState(14);
  const [runnerType, setRunnerType] = useState<"PYTEST" | "JEST" | "FOUNDRY">("PYTEST");
  const [publicWeightBps, setPublicWeightBps] = useState(3000);
  const [hiddenWeightBps, setHiddenWeightBps] = useState(7000);
  const [specContent, setSpecContent] = useState("");
  const [publicTestsContent, setPublicTestsContent] = useState("");
  const [hiddenBase64, setHiddenBase64] = useState("");
  const [hiddenFileName, setHiddenFileName] = useState<string | null>(null);
  const [hiddenFileSize, setHiddenFileSize] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdEscrow, setCreatedEscrow] = useState<EscrowDto | null>(null);
  const [pendingSyncTxHash, setPendingSyncTxHash] = useState<`0x${string}` | null>(null);
  const [syncTxError, setSyncTxError] = useState<string | null>(null);
  const [syncingTx, setSyncingTx] = useState(false);

  const handleHiddenFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      setFormError("Hidden test archive cannot be empty.");
      return;
    }
    if (file.size > MAX_HIDDEN_ARCHIVE_BYTES) {
      setFormError(
        `Hidden test archive (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 10 MB maximum.`
      );
      e.target.value = "";
      return;
    }

    const buffer = await file.arrayBuffer();
    setHiddenBase64(bytesToBase64(new Uint8Array(buffer)));
    setHiddenFileName(file.name);
    setHiddenFileSize(file.size);
  };

  const handleSubmitDraft = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!authenticated) {
      login();
      return;
    }

    const amountUnits = parseUsdcToUnits(amountUsdc);
    if (!amountUnits || amountUnits < MIN_MILESTONE_UNITS) {
      setFormError("Milestone amount must be at least 50.00 USDC.");
      return;
    }

    if (!/^0x[0-9a-fA-F]{40}$/.test(developerWallet.trim())) {
      setFormError("Developer wallet must be a valid 42-character 0x EVM address.");
      return;
    }

    if (minFloorBps < 5000 || minFloorBps > 10000) {
      setFormError("Minimum passing floor must be between 5000 and 10000 bps (50%–100%).");
      return;
    }

    const challengeWindowSec = Math.round(challengeWindowHours * 3600);
    if (
      challengeWindowSec < MIN_CHALLENGE_WINDOW_SEC ||
      challengeWindowSec > MAX_CHALLENGE_WINDOW_SEC
    ) {
      setFormError("Challenge window must be between 24 hours and 168 hours (7 days).");
      return;
    }

    if (publicWeightBps + hiddenWeightBps !== 10_000) {
      setFormError("Public and hidden test weights must sum to exactly 10000 bps (100%).");
      return;
    }

    if (!hiddenBase64) {
      setFormError("Please upload a hidden test suite archive (<= 10 MB).");
      return;
    }

    if (isSyncing) {
      setFormError("Account profile is still syncing with NEXORA. Please wait a second and retry.");
      return;
    }

    if (syncError) {
      setFormError("Profile sync failed. Click Retry Sync above before creating an escrow.");
      return;
    }

    const deadlineAt = new Date(Date.now() + deadlineDays * 86_400_000).toISOString();

    setSubmitting(true);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Authentication token unavailable. Please sign in again.");

      const res = await nexoraApi.createEscrow(token, {
        repoFullName: repoFullName.trim(),
        developerWallet: developerWallet.trim().toLowerCase(),
        developerGithubUsername: developerGithub.trim() || undefined,
        chainId: NEXT_PUBLIC_CHAIN_ID,
        milestones: [
          {
            title: title.trim(),
            amountUsdcUnits: amountUnits.toString(),
            minFloorBps,
            challengeWindowSec,
            deadlineAt,
            specContent,
            publicTestsContent,
            hiddenTestsArchiveBase64: hiddenBase64,
            runnerType,
            weightsBps: {
              public: publicWeightBps,
              hidden: hiddenWeightBps
            }
          }
        ]
      });

      setCreatedEscrow(res.escrow);
      setPendingSyncTxHash(null);
      setSyncTxError(null);
      funding.reset();
      await invalidateEscrows();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create draft escrow.");
    } finally {
      setSubmitting(false);
    }
  };

  const syncFundedTransaction = async (
    escrowId: string,
    milestoneId: string,
    txHash: `0x${string}`
  ) => {
    setSyncingTx(true);
    setSyncTxError(null);
    setPendingSyncTxHash(txHash);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Authentication token unavailable for transaction sync.");
      const synced = await nexoraApi.syncMilestoneTx(token, escrowId, milestoneId, { txHash });
      setCreatedEscrow(synced.escrow);
      setPendingSyncTxHash(null);
      await invalidateEscrows();
    } catch (err) {
      setSyncTxError(
        err instanceof Error
          ? err.message
          : "Escrow funded on-chain, but database sync failed. Click Retry Sync Tx."
      );
    } finally {
      setSyncingTx(false);
    }
  };

  if (createdEscrow && createdEscrow.milestones[0]) {
    const milestone = createdEscrow.milestones[0];
    const amountUnits = BigInt(milestone.amountUsdcUnits);
    const deadlineUnixSec = Math.floor(new Date(milestone.deadlineAt).getTime() / 1000);

    return (
      <div className="space-y-6">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-sky-400">
                {milestone.status === "FUNDED"
                  ? `Escrow Funded & Linked On-Chain (#${milestone.onchainMilestoneId ?? "?"})`
                  : "Draft Escrow Created & Encrypted Vault Pinned"}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-950 dark:text-white">
                {createdEscrow.repoFullName} — {milestone.title}
              </h2>
            </div>
            <Link
              href={`/escrows/${createdEscrow.id}`}
              className="text-sm font-medium text-blue-700 hover:underline dark:text-sky-400"
            >
              Open Escrow Detail &rarr;
            </Link>
          </div>
          <dl className="mt-4 grid gap-2 border-t border-blue-200/70 pt-4 text-xs sm:grid-cols-3 dark:border-blue-500/20">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Spec Hash</dt>
              <dd className="font-mono-hash truncate text-slate-800 dark:text-slate-200">
                {milestone.specHash}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Public Tests Hash</dt>
              <dd className="font-mono-hash truncate text-slate-800 dark:text-slate-200">
                {milestone.publicTestsHash}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Hidden Tests Hash</dt>
              <dd className="font-mono-hash truncate text-slate-800 dark:text-slate-200">
                {milestone.hiddenTestsHash}
              </dd>
            </div>
          </dl>
        </Card>

        {syncTxError && (
          <div className="space-y-2">
            <ErrorAlert title="Database Sync Pending" message={syncTxError} />
            {pendingSyncTxHash && (
              <Button
                variant="secondary"
                loading={syncingTx}
                onClick={() =>
                  void syncFundedTransaction(createdEscrow.id, milestone.id, pendingSyncTxHash)
                }
              >
                Retry Sync Tx
              </Button>
            )}
          </div>
        )}

        <FundingStepper
          milestoneTitle={milestone.title}
          amountUsdcUnits={amountUnits}
          developerWallet={createdEscrow.developerWallet}
          chainId={createdEscrow.chainId}
          step={funding.step}
          approveTxHash={funding.approveTxHash}
          fundTxHash={funding.fundTxHash}
          errorMessage={funding.errorMessage}
          needsApproval={funding.currentAllowance < amountUnits}
          onStartFunding={async () => {
            const txHash = await funding.executeFunding({
              developerWallet: createdEscrow.developerWallet as `0x${string}`,
              amountUsdcUnits: amountUnits,
              minFloorBps: milestone.minFloorBps,
              challengeWindowSec: milestone.challengeWindowSec,
              deadlineUnixSec,
              specHash: milestone.specHash as `0x${string}`,
              publicTestsHash: milestone.publicTestsHash as `0x${string}`,
              hiddenTestsHash: milestone.hiddenTestsHash as `0x${string}`
            });
            if (txHash) {
              await syncFundedTransaction(createdEscrow.id, milestone.id, txHash);
            }
          }}
        />
      </div>
    );
  }

  return (
    <Card>
      {authenticated && syncError && (
        <div className="mb-6 space-y-2">
          <ErrorAlert title="Profile Sync Failed" message={syncError} />
          <Button variant="secondary" onClick={() => void retrySync()}>
            Retry Sync
          </Button>
        </div>
      )}
      <form onSubmit={(e) => void handleSubmitDraft(e)} className="space-y-6" noValidate>
        <div>
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            1. Repository & Counterparty
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="repoFullName"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                GitHub Repository (owner/repo)
              </label>
              <input
                id="repoFullName"
                type="text"
                required
                value={repoFullName}
                onChange={(e) => setRepoFullName(e.target.value)}
                placeholder="org/backend-service"
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="developerWallet"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Developer Base Wallet Address
              </label>
              <input
                id="developerWallet"
                type="text"
                required
                value={developerWallet}
                onChange={(e) => setDeveloperWallet(e.target.value)}
                placeholder="0x..."
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="developerGithub"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Developer GitHub Handle (optional)
              </label>
              <input
                id="developerGithub"
                type="text"
                value={developerGithub}
                onChange={(e) => setDeveloperGithub(e.target.value)}
                placeholder="octocat"
                className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-blue-200/70 pt-6 dark:border-blue-500/20">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            2. Milestone Terms & Challenge Window
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="milestoneTitle"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Milestone Title
              </label>
              <input
                id="milestoneTitle"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Implement OAuth2 & Rate Limiter API"
                className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="amountUsdc"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Milestone Amount (USDC, min 50)
              </label>
              <input
                id="amountUsdc"
                type="text"
                required
                value={amountUsdc}
                onChange={(e) => setAmountUsdc(e.target.value)}
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="minFloorBps"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Minimum Passing Floor (5000–10000 bps)
              </label>
              <input
                id="minFloorBps"
                type="number"
                min={5000}
                max={10000}
                value={minFloorBps}
                onChange={(e) => setMinFloorBps(Number(e.target.value))}
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="challengeWindowHours"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Challenge Window (24h–168h)
              </label>
              <input
                id="challengeWindowHours"
                type="number"
                min={24}
                max={168}
                value={challengeWindowHours}
                onChange={(e) => setChallengeWindowHours(Number(e.target.value))}
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="deadlineDays"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Delivery Deadline (days from now)
              </label>
              <input
                id="deadlineDays"
                type="number"
                min={1}
                max={180}
                value={deadlineDays}
                onChange={(e) => setDeadlineDays(Number(e.target.value))}
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-blue-200/70 pt-6 dark:border-blue-500/20">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            3. Specification & Test Vault (Public + Encrypted Hidden)
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="runnerType"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Test Runner
              </label>
              <select
                id="runnerType"
                value={runnerType}
                onChange={(e) => setRunnerType(e.target.value as "PYTEST" | "JEST" | "FOUNDRY")}
                className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              >
                <option value="PYTEST">pytest (Python)</option>
                <option value="JEST">jest (TypeScript/JS)</option>
                <option value="FOUNDRY">foundry (Solidity)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="publicWeightBps"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Public Weight (bps)
              </label>
              <input
                id="publicWeightBps"
                type="number"
                min={1}
                max={9999}
                value={publicWeightBps}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setPublicWeightBps(val);
                  setHiddenWeightBps(10_000 - val);
                }}
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="hiddenWeightBps"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Hidden Weight (bps)
              </label>
              <input
                id="hiddenWeightBps"
                type="number"
                min={1}
                max={9999}
                value={hiddenWeightBps}
                onChange={(e) => setHiddenWeightBps(Number(e.target.value))}
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="specContent"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Technical Specification (pinned via SHA-256)
              </label>
              <textarea
                id="specContent"
                required
                rows={3}
                value={specContent}
                onChange={(e) => setSpecContent(e.target.value)}
                placeholder="Describe exact API endpoints, acceptance criteria, and edge cases..."
                className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="publicTestsContent"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Public Test Suite (visible to developer)
              </label>
              <textarea
                id="publicTestsContent"
                required
                rows={3}
                value={publicTestsContent}
                onChange={(e) => setPublicTestsContent(e.target.value)}
                placeholder="def test_health_endpoint(): ..."
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-blue-500/30 dark:bg-obsidian-950 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="hiddenArchive"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Hidden Test Archive (AES-256-GCM Encrypted at Rest, max 10 MB)
              </label>
              <input
                id="hiddenArchive"
                type="file"
                onChange={(e) => void handleHiddenFileChange(e)}
                className="mt-1 block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border file:border-blue-200 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-blue-800 hover:file:bg-blue-100 dark:text-slate-300 dark:file:border-blue-500/30 dark:file:bg-obsidian-800 dark:file:text-sky-300 dark:hover:file:bg-obsidian-700"
              />
              {hiddenFileName && (
                <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                  Loaded <span className="font-medium">{hiddenFileName}</span> (
                  {(hiddenFileSize / 1024).toFixed(1)} KB)
                </p>
              )}
            </div>
          </div>
        </div>

        {formError && <ErrorAlert title="Validation Error" message={formError} />}
        {authUnavailableMessage && (
          <ErrorAlert title="Authentication Not Configured" message={authUnavailableMessage} />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-200/70 pt-5 dark:border-blue-500/20">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            1.5% platform fee applies strictly on released developer funds.
          </p>
          <Button type="submit" variant="primary" loading={submitting}>
            {authenticated ? "Create Draft & Encrypt Vault" : "Sign in to Continue"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

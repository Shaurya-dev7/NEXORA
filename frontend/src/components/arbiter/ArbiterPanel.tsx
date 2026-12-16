"use client";

import { ExternalLink, Eye, Gavel, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { ArbiterQueueItemDto, ArbiterVaultSourceDto } from "@/lib/api";
import {
  BPS_DENOMINATOR,
  describeDepositOutcomeRule,
  formatBpsPercent,
  formatUsdc,
  previewPayout,
  truncateHex
} from "@/lib/format";

export interface ArbiterPanelProps {
  disputes: ArbiterQueueItemDto[];
  arbiters: string[];
  activeWallet: string | null;
  isArbiterRole: boolean;
  busyMilestoneId?: string | null;
  errorMessage?: string | null;
  onInspectVault: (milestoneId: string) => Promise<ArbiterVaultSourceDto>;
  onPinRulingEvidence: (
    milestoneId: string,
    summary: string,
    proposedDevBps: number
  ) => Promise<string>;
  onSubmitRuling: (params: {
    milestoneId: string;
    onchainMilestoneId: string;
    devBps: number;
    clientBps: number;
    rulingEvidenceHash: `0x${string}`;
  }) => Promise<void>;
}

function ArbiterDisputeItem({
  item,
  arbiters,
  activeWallet,
  busy,
  onInspectVault,
  onPinRulingEvidence,
  onSubmitRuling
}: {
  item: ArbiterQueueItemDto;
  arbiters: string[];
  activeWallet: string | null;
  busy: boolean;
  onInspectVault: (milestoneId: string) => Promise<ArbiterVaultSourceDto>;
  onPinRulingEvidence: (
    milestoneId: string,
    summary: string,
    proposedDevBps: number
  ) => Promise<string>;
  onSubmitRuling: ArbiterPanelProps["onSubmitRuling"];
}) {
  const existingEvidenceHash =
    item.disputes.find((d) => d.rulingEvidenceHash)?.rulingEvidenceHash ?? "";

  const [devBps, setDevBps] = useState<number>(5_000);
  const [rationale, setRationale] = useState("");
  const [rulingHash, setRulingHash] = useState(existingEvidenceHash);
  const [vaultSource, setVaultSource] = useState<ArbiterVaultSourceDto | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [loadingVault, setLoadingVault] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const clientBps = Number(BPS_DENOMINATOR) - devBps;
  const amountUnits = BigInt(item.amountUsdcUnits);
  const payout = previewPayout(amountUnits, BigInt(devBps));
  const isLayer4Active = item.status === "ARBITRATION_ACTIVE";

  const isSeatHolder =
    Boolean(activeWallet) &&
    arbiters.some((a) => a.toLowerCase() === activeWallet!.toLowerCase());

  const handleInspectVault = async () => {
    setLocalError(null);
    setLoadingVault(true);
    try {
      const vault = await onInspectVault(item.milestoneId);
      setVaultSource(vault);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to load hidden test source.");
    } finally {
      setLoadingVault(false);
    }
  };

  const handlePrepareConfirm = async () => {
    setLocalError(null);
    if (!item.onchainMilestoneId) {
      setLocalError("Milestone is missing an on-chain milestone ID.");
      return;
    }

    let resolvedHash = rulingHash.trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(resolvedHash)) {
      if (rationale.trim().length < 10) {
        setLocalError(
          "Provide either a 66-char ruling evidence hash or a rationale (>= 10 chars) to pin."
        );
        return;
      }
      try {
        resolvedHash = await onPinRulingEvidence(item.milestoneId, rationale.trim(), devBps);
        setRulingHash(resolvedHash);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : "Failed to pin ruling evidence.");
        return;
      }
    }

    setConfirmOpen(true);
  };

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">{item.title}</h2>
            <Badge tone={isLayer4Active ? "rose" : "amber"}>{item.status}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Repo:{" "}
            <span className="font-mono-hash font-medium text-slate-950 dark:text-white">
              {item.escrow.repoFullName}
            </span>{" "}
            &middot; Principal:{" "}
            <span className="font-mono-hash font-semibold text-blue-700 dark:text-sky-300">
              {formatUsdc(amountUnits)}
            </span>
          </p>
        </div>

        <a
          href={item.diffUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-blue-400 hover:bg-blue-50 dark:border-blue-500/30 dark:bg-obsidian-800 dark:text-slate-100 dark:hover:border-blue-400 dark:hover:bg-obsidian-700"
        >
          Inspect Git Diff <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Pinned Commitments */}
      <dl className="grid gap-3 rounded-xl border border-blue-200/70 bg-blue-50/45 p-3.5 text-xs sm:grid-cols-4 dark:border-blue-500/20 dark:bg-obsidian-950/80">
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Spec Hash</dt>
          <dd
            className="font-mono-hash truncate text-slate-900 dark:text-slate-100"
            title={item.specHash}
          >
            {truncateHex(item.specHash, 8, 6)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Public Tests Hash</dt>
          <dd
            className="font-mono-hash truncate text-slate-900 dark:text-slate-100"
            title={item.publicTestsHash}
          >
            {truncateHex(item.publicTestsHash, 8, 6)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Hidden Tests Hash</dt>
          <dd
            className="font-mono-hash truncate text-slate-900 dark:text-slate-100"
            title={item.hiddenTestsHash}
          >
            {truncateHex(item.hiddenTestsHash, 8, 6)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Evidence Hash</dt>
          <dd className="font-mono-hash truncate text-slate-900 dark:text-slate-100">
            {existingEvidenceHash ? truncateHex(existingEvidenceHash, 8, 6) : "None pinned yet"}
          </dd>
        </div>
      </dl>

      {/* Sanitized Referee Logs */}
      {item.refereeRuns[0]?.sanitizedLog && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Latest Sanitized Sandbox Log ({item.refereeRuns[0].status},{" "}
            {item.refereeRuns[0].scoreBps ?? 0} bps)
          </p>
          <pre className="font-mono-hash mt-1.5 max-h-40 overflow-auto rounded-xl border border-blue-500/25 bg-slate-950 p-3 text-xs text-sky-100">
            {item.refereeRuns[0].sanitizedLog}
          </pre>
        </div>
      )}

      {/* Confidential Layer 4 Hidden Test Inspection */}
      <div className="rounded-xl border border-blue-200/70 bg-blue-50/30 p-3.5 dark:border-blue-500/20 dark:bg-obsidian-950/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-950 dark:text-white">
              Confidential Hidden Test Source (Layer 4 ARBITRATION_ACTIVE Only)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audit-logged access with Cache-Control: no-store.
            </p>
          </div>
          <Button
            variant="secondary"
            disabled={!isLayer4Active}
            loading={loadingVault}
            onClick={() => void handleInspectVault()}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            {isLayer4Active ? "Decrypt & Inspect Hidden Tests" : "Locked Until Layer 4 Active"}
          </Button>
        </div>

        {vaultSource && (
          <pre className="font-mono-hash mt-3 max-h-56 overflow-auto rounded-lg border border-amber-300/70 bg-amber-50/70 p-3 text-xs text-slate-900 dark:border-amber-500/35 dark:bg-obsidian-950 dark:text-amber-200">
            {vaultSource.hiddenTestsUtf8Preview}
          </pre>
        )}
      </div>

      {/* 2-of-3 Multisig Seat Status & Ruling Form */}
      {isLayer4Active && (
        <div className="space-y-4 rounded-xl border border-blue-300/80 bg-blue-50/45 p-4 dark:border-blue-500/30 dark:bg-obsidian-950/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Cast 2-of-3 Binding Arbiter Ruling
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Authorized seats:{" "}
                {arbiters.length > 0
                  ? arbiters.map((a) => truncateHex(a)).join(" · ")
                  : "Pending contract deployment"}
              </p>
            </div>
            {!isSeatHolder && arbiters.length > 0 && (
              <Badge tone="amber">Connected wallet not in active 3-seat set</Badge>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`arbDevBps-${item.milestoneId}`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Developer Award ({formatBpsPercent(devBps)} / {devBps} bps) — Client{" "}
                {formatBpsPercent(clientBps)}
              </label>
              <input
                id={`arbDevBps-${item.milestoneId}`}
                type="number"
                min={0}
                max={10_000}
                value={devBps}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (!Number.isNaN(n)) {
                    setDevBps(Math.max(0, Math.min(10_000, Math.round(n))));
                  }
                }}
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-blue-500/30 dark:bg-obsidian-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor={`arbHash-${item.milestoneId}`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Ruling Evidence Hash (bytes32)
              </label>
              <input
                id={`arbHash-${item.milestoneId}`}
                type="text"
                value={rulingHash}
                onChange={(e) => setRulingHash(e.target.value)}
                placeholder="0x... or leave blank to pin rationale below"
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-blue-500/30 dark:bg-obsidian-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`arbRationale-${item.milestoneId}`}
              className="block text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              Ruling Rationale (hashed via SHA-256 if no bytes32 hash supplied)
            </label>
            <textarea
              id={`arbRationale-${item.milestoneId}`}
              rows={2}
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              placeholder="Summarize spec vs. hidden test verification findings..."
              className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-blue-500/30 dark:bg-obsidian-900 dark:text-slate-100"
            />
          </div>

          <p className="rounded-xl border border-blue-200/70 bg-white/95 p-3 text-xs text-slate-700 dark:border-blue-500/20 dark:bg-obsidian-900/90 dark:text-slate-300">
            <strong>Deposit Outcome Preview:</strong> {describeDepositOutcomeRule(devBps)}
          </p>

          {localError && <ErrorAlert message={localError} />}

          <div className="flex justify-end">
            <Button variant="primary" loading={busy} onClick={() => void handlePrepareConfirm()}>
              <Gavel className="h-4 w-4" aria-hidden="true" />
              Submit Arbiter Vote
            </Button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Confirm 2-of-3 Arbitration Ruling Vote"
        confirmLabel="Cast Binding Vote"
        loading={busy}
        onConfirm={async () => {
          setConfirmOpen(false);
          await onSubmitRuling({
            milestoneId: item.milestoneId,
            onchainMilestoneId: item.onchainMilestoneId!,
            devBps,
            clientBps,
            rulingEvidenceHash: rulingHash as `0x${string}`
          });
        }}
        onCancel={() => setConfirmOpen(false)}
      >
        <div className="space-y-2">
          <p>
            You are voting to distribute{" "}
            <span className="font-semibold text-slate-950 dark:text-white">
              {formatBpsPercent(devBps)} Developer ({formatUsdc(payout.netDevPayout)} net,{" "}
              {formatUsdc(payout.platformFee)} fee)
            </span>{" "}
            and{" "}
            <span className="font-semibold text-slate-950 dark:text-white">
              {formatBpsPercent(clientBps)} Client ({formatUsdc(payout.clientRefund)})
            </span>
            .
          </p>
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 p-3 text-xs text-slate-700 dark:border-blue-500/25 dark:bg-obsidian-950/90 dark:text-slate-300">
            <p className="font-semibold text-slate-950 dark:text-white">
              PRD §12.4 Deposit Outcome Rule:
            </p>
            <p className="mt-1">{describeDepositOutcomeRule(devBps)}</p>
          </div>
        </div>
      </ConfirmModal>
    </Card>
  );
}

export function ArbiterPanel({
  disputes,
  arbiters,
  activeWallet,
  isArbiterRole,
  busyMilestoneId = null,
  errorMessage = null,
  onInspectVault,
  onPinRulingEvidence,
  onSubmitRuling
}: ArbiterPanelProps) {
  if (!isArbiterRole) {
    return (
      <Card className="border-rose-300/80 bg-rose-50/45 dark:border-rose-500/35 dark:bg-rose-950/25">
        <div className="flex items-start gap-3">
          <ShieldAlert
            className="mt-0.5 h-5 w-5 text-rose-600 dark:text-rose-400"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">
              Restricted Technical Arbiter Panel
            </h2>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
              Access is restricted strictly to vetted Technical Arbiters (`ARBITER` role).
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {errorMessage && <ErrorAlert title="Arbitration Error" message={errorMessage} />}

      {disputes.length === 0 ? (
        <EmptyState
          title="No active disputes in queue"
          description="Layer 2–4 milestone disputes requiring Technical Arbiter visibility will appear here."
        />
      ) : (
        disputes.map((item) => (
          <ArbiterDisputeItem
            key={item.milestoneId}
            item={item}
            arbiters={arbiters}
            activeWallet={activeWallet}
            busy={busyMilestoneId === item.milestoneId}
            onInspectVault={onInspectVault}
            onPinRulingEvidence={onPinRulingEvidence}
            onSubmitRuling={onSubmitRuling}
          />
        ))
      )}
    </div>
  );
}

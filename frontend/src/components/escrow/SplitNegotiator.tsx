"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { MilestoneStatus } from "@/lib/api";
import {
  BPS_DENOMINATOR,
  formatBpsPercent,
  formatUsdc,
  previewPayout,
  truncateHex
} from "@/lib/format";

export interface OnchainSplitProposalView {
  proposer: string;
  devBps: number;
  clientBps: number;
  active: boolean;
}

export interface SplitNegotiatorProps {
  milestoneStatus: MilestoneStatus;
  amountUsdcUnits: bigint;
  activeWallet: string | null;
  isParticipant: boolean;
  activeProposal: OnchainSplitProposalView | null;
  busy?: boolean;
  errorMessage?: string | null;
  onProposeSplit: (devBps: number, clientBps: number) => Promise<void>;
  onAcceptSplit: () => Promise<void>;
  onPinEvidence?: (summary: string, proposedDevBps: number) => Promise<string | null>;
}

const ALLOWED_SPLIT_STATES = new Set<MilestoneStatus>([
  "FUNDED",
  "VERIFYING",
  "DISPUTED_NEGOTIATION"
]);

export function SplitNegotiator({
  milestoneStatus,
  amountUsdcUnits,
  activeWallet,
  isParticipant,
  activeProposal,
  busy = false,
  errorMessage = null,
  onProposeSplit,
  onAcceptSplit,
  onPinEvidence
}: SplitNegotiatorProps) {
  const [devBps, setDevBps] = useState<number>(activeProposal?.active ? activeProposal.devBps : 7_500);
  const [evidenceSummary, setEvidenceSummary] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [pinnedHash, setPinnedHash] = useState<string | null>(null);
  const [confirmAcceptOpen, setConfirmAcceptOpen] = useState(false);

  if (!ALLOWED_SPLIT_STATES.has(milestoneStatus)) {
    return null;
  }

  const clientBps = Number(BPS_DENOMINATOR) - devBps;
  const preview = previewPayout(amountUsdcUnits, BigInt(devBps));

  const isOwnProposal =
    Boolean(activeProposal?.active && activeWallet) &&
    activeProposal!.proposer.toLowerCase() === activeWallet!.toLowerCase();

  const handlePropose = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!Number.isInteger(devBps) || devBps < 0 || devBps > 10_000) {
      setLocalError("Developer share must be an integer between 0 and 10000 bps.");
      return;
    }

    if (evidenceSummary.trim().length >= 10 && onPinEvidence) {
      const hash = await onPinEvidence(evidenceSummary.trim(), devBps);
      if (hash) setPinnedHash(hash);
    }
    await onProposeSplit(devBps, clientBps);
  };

  return (
    <div className="space-y-4 rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 dark:border-blue-500/25 dark:bg-obsidian-950/75">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
            Layer 2: Mutual Split Negotiation (0 Arbitration Fee)
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Available in {milestoneStatus} — propose or counter a custom split summing to 100%.
          </p>
        </div>
        <Badge tone="blue">Layer 2</Badge>
      </div>

      {activeProposal?.active && (
        <div className="rounded-xl border border-blue-300/80 bg-white/95 p-3.5 text-xs dark:border-blue-500/35 dark:bg-obsidian-900/90">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-slate-950 dark:text-white">
                Active On-Chain Split Proposal: {formatBpsPercent(activeProposal.devBps)} Dev /{" "}
                {formatBpsPercent(activeProposal.clientBps)} Client
              </p>
              <p className="font-mono-hash mt-0.5 text-slate-500 dark:text-slate-400">
                Proposed by {truncateHex(activeProposal.proposer)}
              </p>
            </div>
            {isParticipant && (
              <Button
                variant="primary"
                disabled={isOwnProposal || busy}
                loading={busy}
                onClick={() => setConfirmAcceptOpen(true)}
              >
                {isOwnProposal ? "Awaiting Counterparty" : "Accept Split & Settle"}
              </Button>
            )}
          </div>
          {isOwnProposal && (
            <p className="mt-1.5 text-amber-700 dark:text-amber-300">
              You proposed this split; only the counterparty can accept it.
            </p>
          )}
        </div>
      )}

      {isParticipant && (
        <form onSubmit={(e) => void handlePropose(e)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="splitDevBps"
                className="block text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Developer Share ({formatBpsPercent(devBps)} / {devBps} bps)
              </label>
              <input
                id="splitDevBps"
                type="range"
                min={0}
                max={10_000}
                step={100}
                value={devBps}
                onChange={(e) => setDevBps(Number(e.target.value))}
                className="mt-2 w-full accent-blue-600 dark:accent-sky-400"
              />
            </div>
            <div>
              <label
                htmlFor="splitDevInput"
                className="block text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Exact Basis Points (Dev / Client = {devBps} / {clientBps})
              </label>
              <input
                id="splitDevInput"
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
                className="font-mono-hash mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-blue-500/30 dark:bg-obsidian-900 dark:text-slate-100 dark:focus:border-sky-400"
              />
            </div>
          </div>

          <dl className="grid grid-cols-3 gap-2 rounded-xl border border-blue-200/70 bg-white/95 p-3 text-xs dark:border-blue-500/20 dark:bg-obsidian-900/90">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Net Dev</dt>
              <dd className="font-mono-hash font-semibold text-emerald-700 dark:text-emerald-400">
                {formatUsdc(preview.netDevPayout)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">1.5% Fee</dt>
              <dd className="font-mono-hash text-slate-700 dark:text-slate-300">
                {formatUsdc(preview.platformFee)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Client Refund</dt>
              <dd className="font-mono-hash font-semibold text-slate-950 dark:text-white">
                {formatUsdc(preview.clientRefund)}
              </dd>
            </div>
          </dl>

          {onPinEvidence && (
            <div>
              <label
                htmlFor="splitRationale"
                className="block text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Optional Rationale / Evidence Summary (pinned via SHA-256)
              </label>
              <input
                id="splitRationale"
                type="text"
                value={evidenceSummary}
                onChange={(e) => setEvidenceSummary(e.target.value)}
                placeholder="e.g., 8/10 endpoints complete; proposing 80/20 split."
                className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-blue-500/30 dark:bg-obsidian-900 dark:text-slate-100 dark:focus:border-sky-400"
              />
              {pinnedHash && (
                <p className="font-mono-hash mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                  Pinned evidence hash: {pinnedHash}
                </p>
              )}
            </div>
          )}

          {(localError || errorMessage) && (
            <ErrorAlert message={localError ?? errorMessage ?? ""} />
          )}

          <div className="flex justify-end">
            <Button type="submit" variant="secondary" loading={busy}>
              {activeProposal?.active ? "Counter-Propose Split" : "Propose Split On-Chain"}
            </Button>
          </div>
        </form>
      )}

      {activeProposal?.active && (
        <ConfirmModal
          open={confirmAcceptOpen}
          title="Accept Mutual Settlement Split"
          confirmLabel="Accept & Settle Atomically"
          loading={busy}
          onConfirm={async () => {
            setConfirmAcceptOpen(false);
            await onAcceptSplit();
          }}
          onCancel={() => setConfirmAcceptOpen(false)}
        >
          <p>
            Accepting this proposal immediately settles the milestone at{" "}
            <span className="font-semibold text-slate-950 dark:text-white">
              {formatBpsPercent(activeProposal.devBps)} Developer /{" "}
              {formatBpsPercent(activeProposal.clientBps)} Client
            </span>{" "}
            with <span className="font-semibold">0 USDC arbitration fee</span>.
          </p>
        </ConfirmModal>
      )}
    </div>
  );
}

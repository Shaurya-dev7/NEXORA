"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { MilestoneStatus } from "@/lib/api";
import { calculateArbitrationDeposit, formatUsdc, truncateHex } from "@/lib/format";
import { ChallengeCountdown } from "./ChallengeCountdown";

export interface OnchainArbitrationView {
  requiredDeposit: bigint;
  depositDeadline: number; // unix seconds
  firstDepositor: string;
  clientDeposited: boolean;
  devDeposited: boolean;
}

export interface ArbitrationPanelProps {
  milestoneStatus: MilestoneStatus;
  amountUsdcUnits: bigint;
  activeWallet: string | null;
  isParticipant: boolean;
  arbitrationState: OnchainArbitrationView | null;
  nowMs?: number;
  busy?: boolean;
  errorMessage?: string | null;
  onEscalate: (requiredDeposit: bigint) => Promise<void>;
  onMatchDeposit: (requiredDeposit: bigint) => Promise<void>;
  onClaimDefaultWin: () => Promise<void>;
}

const ALLOWED_ARB_STATES = new Set<MilestoneStatus>([
  "DISPUTED_NEGOTIATION",
  "ARBITRATION_DEPOSIT",
  "ARBITRATION_ACTIVE"
]);

export function ArbitrationPanel({
  milestoneStatus,
  amountUsdcUnits,
  activeWallet,
  isParticipant,
  arbitrationState,
  nowMs = Date.now(),
  busy = false,
  errorMessage = null,
  onEscalate,
  onMatchDeposit,
  onClaimDefaultWin
}: ArbitrationPanelProps) {
  const [confirmMode, setConfirmMode] = useState<"escalate" | "match" | null>(null);

  if (!ALLOWED_ARB_STATES.has(milestoneStatus)) {
    return null;
  }

  const requiredDeposit =
    arbitrationState && arbitrationState.requiredDeposit > 0n
      ? arbitrationState.requiredDeposit
      : calculateArbitrationDeposit(amountUsdcUnits);

  const deadlineMs = (arbitrationState?.depositDeadline ?? 0) * 1000;
  const depositWindowExpired = deadlineMs > 0 && nowMs > deadlineMs;
  const isFirstDepositor =
    Boolean(arbitrationState?.firstDepositor && activeWallet) &&
    arbitrationState!.firstDepositor.toLowerCase() === activeWallet!.toLowerCase();

  return (
    <div className="space-y-4 rounded-lg border border-rose-200 bg-rose-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Layer 3: Skin-in-the-Game Arbitration Deposit
          </h4>
          <p className="text-xs text-slate-600">
            Required stake: 5% of milestone value (clamped 25–250 USDC) ={" "}
            <span className="font-mono-hash font-semibold text-slate-900">
              {formatUsdc(requiredDeposit)}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {milestoneStatus === "ARBITRATION_DEPOSIT" && deadlineMs > 0 && (
            <ChallengeCountdown label="Match Window" target={deadlineMs} tone="rose" />
          )}
          <Badge tone="rose">{milestoneStatus}</Badge>
        </div>
      </div>

      {milestoneStatus === "DISPUTED_NEGOTIATION" && isParticipant && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white p-3 text-xs">
          <p className="text-slate-700">
            Deadlocked? Escalate to 2-of-3 Technical Arbitration by staking{" "}
            <span className="font-mono-hash font-semibold">{formatUsdc(requiredDeposit)}</span>.
            Counterparty gets 48h to match or forfeit 100%.
          </p>
          <Button variant="danger" loading={busy} onClick={() => setConfirmMode("escalate")}>
            Approve &amp; Escalate ({formatUsdc(requiredDeposit)})
          </Button>
        </div>
      )}

      {milestoneStatus === "ARBITRATION_DEPOSIT" && arbitrationState && (
        <div className="space-y-3 rounded-md border border-slate-200 bg-white p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-slate-900">
                First Stake Posted by {truncateHex(arbitrationState.firstDepositor)}
              </p>
              <p className="text-slate-600">
                Client staked: {arbitrationState.clientDeposited ? "Yes" : "No"} &middot; Developer
                staked: {arbitrationState.devDeposited ? "Yes" : "No"}
              </p>
            </div>

            {depositWindowExpired ? (
              <Button variant="primary" loading={busy} onClick={() => void onClaimDefaultWin()}>
                Claim 100% Default Win
              </Button>
            ) : isParticipant && !isFirstDepositor ? (
              <Button variant="danger" loading={busy} onClick={() => setConfirmMode("match")}>
                Approve &amp; Match Deposit ({formatUsdc(requiredDeposit)})
              </Button>
            ) : (
              <Badge tone="amber">Awaiting Counterparty Deposit</Badge>
            )}
          </div>
        </div>
      )}

      {milestoneStatus === "ARBITRATION_ACTIVE" && (
        <p className="rounded-md border border-rose-200 bg-white p-3 text-xs font-medium text-slate-800">
          Both parties have staked {formatUsdc(requiredDeposit)}. Escalated to the 2-of-3 Technical
          Arbiter Multisig (<span className="font-mono-hash">/arbiter</span>) for final ruling.
        </p>
      )}

      {errorMessage && <ErrorAlert message={errorMessage} />}

      <ConfirmModal
        open={confirmMode !== null}
        title={
          confirmMode === "escalate"
            ? "Confirm Arbitration Stake & Escalation"
            : "Confirm Matching Arbitration Deposit"
        }
        confirmLabel="Approve USDC & Stake"
        loading={busy}
        onConfirm={async () => {
          const mode = confirmMode;
          setConfirmMode(null);
          if (mode === "escalate") {
            await onEscalate(requiredDeposit);
          } else if (mode === "match") {
            await onMatchDeposit(requiredDeposit);
          }
        }}
        onCancel={() => setConfirmMode(null)}
      >
        <div className="space-y-2">
          <p>
            You are approving and staking{" "}
            <span className="font-mono-hash font-semibold text-slate-900">
              {formatUsdc(requiredDeposit)}
            </span>
            .
          </p>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
            <p className="font-semibold text-slate-900">PRD §12.4 Deposit Outcome Rule:</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                <strong>devBps &gt; 5000:</strong> Developer wins deposit back; Client&apos;s
                deposit pays the Arbiters.
              </li>
              <li>
                <strong>devBps &lt; 5000:</strong> Client wins deposit back; Developer&apos;s
                deposit pays the Arbiters.
              </li>
              <li>
                <strong>5000 / 5000 exact tie:</strong> Both parties receive 50% of their deposit
                back; remaining 50% pays the Arbiters.
              </li>
            </ul>
          </div>
        </div>
      </ConfirmModal>
    </div>
  );
}

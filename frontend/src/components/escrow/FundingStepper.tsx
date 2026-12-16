"use client";

import { CheckCircle2, ExternalLink, Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { FundingStepState } from "@/hooks/useEscrowFunding";
import { baseScanTxUrl, BPS_DENOMINATOR, formatUsdc, previewPayout } from "@/lib/format";

export interface FundingStepperProps {
  milestoneTitle: string;
  amountUsdcUnits: bigint;
  developerWallet: string;
  chainId?: number;
  step: FundingStepState;
  approveTxHash: `0x${string}` | null;
  fundTxHash: `0x${string}` | null;
  errorMessage: string | null;
  needsApproval: boolean;
  onStartFunding: () => Promise<void>;
}

export function FundingStepper({
  milestoneTitle,
  amountUsdcUnits,
  developerWallet,
  chainId = 84532,
  step,
  approveTxHash,
  fundTxHash,
  errorMessage,
  needsApproval,
  onStartFunding
}: FundingStepperProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const payoutAtFullPass = previewPayout(amountUsdcUnits, BPS_DENOMINATOR);
  const isBusy =
    step === "approving" ||
    step === "waiting_approval" ||
    step === "funding" ||
    step === "waiting_funding";

  const step1Done =
    !needsApproval ||
    step === "funding" ||
    step === "waiting_funding" ||
    step === "success" ||
    Boolean(approveTxHash && step !== "approving" && step !== "waiting_approval");
  const step2Done = step === "success";

  const handleConfirm = async () => {
    setConfirmOpen(false);
    await onStartFunding();
  };

  return (
    <Card className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">
            Lock USDC Escrow On-Chain
          </h3>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            Milestone:{" "}
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {milestoneTitle}
            </span>
          </p>
        </div>
        <Badge tone={step === "success" ? "emerald" : "blue"}>
          {step === "success" ? "FUNDED" : "DRAFT -> FUNDED"}
        </Badge>
      </div>

      {/* Explicit 1/2 -> 2/2 Progress Stepper */}
      <ol className="grid gap-3 sm:grid-cols-2" aria-label="Funding progress">
        <li
          className={`rounded-xl border p-3.5 transition-colors ${
            step1Done
              ? "border-emerald-300/80 bg-emerald-50/65 dark:border-emerald-500/35 dark:bg-emerald-950/35"
              : step === "approving" || step === "waiting_approval"
                ? "border-blue-400 bg-blue-50/80 dark:border-blue-400/60 dark:bg-blue-950/50"
                : "border-blue-200/70 bg-blue-50/35 dark:border-blue-500/20 dark:bg-obsidian-950/75"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
            <span>Step 1/2: Approving USDC</span>
            {step1Done && (
              <CheckCircle2
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {step === "approving"
              ? "Confirm USDC allowance in wallet..."
              : step === "waiting_approval"
                ? "Waiting for Base Sepolia confirmation..."
                : step1Done
                  ? "USDC spending allowance approved."
                  : `Authorize ${formatUsdc(amountUsdcUnits)} allowance.`}
          </p>
          {approveTxHash && (
            <a
              href={baseScanTxUrl(approveTxHash, chainId)}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-sky-400"
            >
              View Approval Tx <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </li>

        <li
          className={`rounded-xl border p-3.5 transition-colors ${
            step2Done
              ? "border-emerald-300/80 bg-emerald-50/65 dark:border-emerald-500/35 dark:bg-emerald-950/35"
              : step === "funding" || step === "waiting_funding"
                ? "border-blue-400 bg-blue-50/80 dark:border-blue-400/60 dark:bg-blue-950/50"
                : "border-blue-200/70 bg-blue-50/35 dark:border-blue-500/20 dark:bg-obsidian-950/75"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
            <span>Step 2/2: Locking Escrow</span>
            {step2Done && (
              <CheckCircle2
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {step === "funding"
              ? "Confirm escrow deposit in wallet..."
              : step === "waiting_funding"
                ? "Pinning spec & test hashes on Base..."
                : step2Done
                  ? "Funds locked and spec hashes pinned on-chain."
                  : "Deposit USDC and pin immutable hashes."}
          </p>
          {fundTxHash && (
            <a
              href={baseScanTxUrl(fundTxHash, chainId)}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-sky-400"
            >
              View Lock Tx <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </li>
      </ol>

      {/* Financial Transparency Breakdown */}
      <dl className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200/80 bg-blue-50/45 p-4 text-sm sm:grid-cols-3 dark:border-blue-500/20 dark:bg-obsidian-950/80">
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Locked Deposit</dt>
          <dd className="font-mono-hash font-semibold text-slate-950 dark:text-white">
            {formatUsdc(amountUsdcUnits)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">
            Platform Fee (1.5% on release)
          </dt>
          <dd className="font-mono-hash font-medium text-slate-800 dark:text-slate-200">
            {formatUsdc(payoutAtFullPass.platformFee)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Net Dev Payout (100% pass)</dt>
          <dd className="font-mono-hash font-medium text-emerald-700 dark:text-emerald-400">
            {formatUsdc(payoutAtFullPass.netDevPayout)}
          </dd>
        </div>
      </dl>

      {errorMessage && <ErrorAlert title="Funding Transaction Error" message={errorMessage} />}

      {step === "success" ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <ShieldCheck
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          Escrow funded and active on Base Sepolia.
        </div>
      ) : (
        <div className="flex justify-end">
          <Button
            variant="primary"
            loading={isBusy}
            onClick={() => setConfirmOpen(true)}
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {isBusy ? "Processing On-Chain..." : "Approve & Lock USDC"}
          </Button>
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Escrow USDC Deposit"
        confirmLabel="Confirm & Sign"
        loading={isBusy}
        onConfirm={() => void handleConfirm()}
        onCancel={() => setConfirmOpen(false)}
      >
        <p>
          You are about to lock{" "}
          <span className="font-mono-hash font-semibold text-slate-950 dark:text-white">
            {formatUsdc(amountUsdcUnits)}
          </span>{" "}
          for developer{" "}
          <span className="font-mono-hash text-xs text-slate-800 dark:text-slate-200">
            {developerWallet}
          </span>
          .
        </p>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Once funded, funds can only be released by passing automated verification, mutual
          settlement, deadline expiry, or 2-of-3 technical arbitration.
        </p>
      </ConfirmModal>
    </Card>
  );
}

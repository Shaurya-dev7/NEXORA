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
          <h3 className="text-base font-semibold text-slate-900">
            Lock USDC Escrow On-Chain
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            Milestone: <span className="font-medium text-slate-800">{milestoneTitle}</span>
          </p>
        </div>
        <Badge tone={step === "success" ? "emerald" : "blue"}>
          {step === "success" ? "FUNDED" : "DRAFT -> FUNDED"}
        </Badge>
      </div>

      {/* Explicit 1/2 -> 2/2 Progress Stepper */}
      <ol className="grid gap-3 sm:grid-cols-2" aria-label="Funding progress">
        <li
          className={`rounded-lg border p-3 ${
            step1Done
              ? "border-emerald-200 bg-emerald-50/60"
              : step === "approving" || step === "waiting_approval"
                ? "border-blue-300 bg-blue-50/70"
                : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-600">
            <span>Step 1/2: Approving USDC</span>
            {step1Done && <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />}
          </div>
          <p className="mt-1 text-xs text-slate-600">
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
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
            >
              View Approval Tx <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </li>

        <li
          className={`rounded-lg border p-3 ${
            step2Done
              ? "border-emerald-200 bg-emerald-50/60"
              : step === "funding" || step === "waiting_funding"
                ? "border-blue-300 bg-blue-50/70"
                : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-600">
            <span>Step 2/2: Locking Escrow</span>
            {step2Done && <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />}
          </div>
          <p className="mt-1 text-xs text-slate-600">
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
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
            >
              View Lock Tx <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </li>
      </ol>

      {/* Financial Transparency Breakdown */}
      <dl className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-slate-500">Locked Deposit</dt>
          <dd className="font-mono-hash font-semibold text-slate-900">
            {formatUsdc(amountUsdcUnits)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Platform Fee (1.5% on release)</dt>
          <dd className="font-mono-hash font-medium text-slate-700">
            {formatUsdc(payoutAtFullPass.platformFee)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Net Dev Payout (100% pass)</dt>
          <dd className="font-mono-hash font-medium text-emerald-700">
            {formatUsdc(payoutAtFullPass.netDevPayout)}
          </dd>
        </div>
      </dl>

      {errorMessage && <ErrorAlert title="Funding Transaction Error" message={errorMessage} />}

      {step === "success" ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-900"
        >
          <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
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
          <span className="font-mono-hash font-semibold text-slate-900">
            {formatUsdc(amountUsdcUnits)}
          </span>{" "}
          for developer{" "}
          <span className="font-mono-hash text-xs text-slate-800">{developerWallet}</span>.
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Once funded, funds can only be released by passing automated verification, mutual
          settlement, deadline expiry, or 2-of-3 technical arbitration.
        </p>
      </ConfirmModal>
    </Card>
  );
}

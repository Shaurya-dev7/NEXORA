import { CheckCircle2, ExternalLink, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { PublicReceiptDto } from "@/lib/api";
import { baseScanTxUrl, formatBpsPercent, formatUsdc, truncateHex } from "@/lib/format";

export function VerificationReceiptView({ receipt }: { receipt: PublicReceiptDto }) {
  const passed = receipt.status === "PASSED";
  const hasSignature = Boolean(receipt.refereeSignature);

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone={passed ? "emerald" : "rose"}>{receipt.status}</Badge>
              <Badge tone="slate">Chain {receipt.escrow.chainId}</Badge>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              {receipt.milestone.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Repository:{" "}
              <span className="font-mono-hash font-medium text-slate-900">
                {receipt.escrow.repoFullName}
              </span>{" "}
              &middot; PR #{receipt.prNumber}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Deterministic Score
            </p>
            <p className="font-mono-hash mt-0.5 text-2xl font-bold text-slate-900">
              {receipt.scoreBps ?? 0} <span className="text-sm font-normal text-slate-500">/ 10000 bps</span>
            </p>
            <p className="text-xs text-slate-500">
              Minimum Floor: {formatBpsPercent(receipt.milestone.minFloorBps)}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
          {hasSignature ? (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span className="text-slate-800">
                ECDSA Verification Receipt signed by authorized Technical Referee.
              </span>
            </>
          ) : (
            <>
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span className="text-slate-800">
                No payout receipt signature issued (score below floor or run incomplete).
              </span>
            </>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-slate-900">
          Weighted USDC Payout Breakdown
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-xs text-slate-500">Milestone Principal</dt>
            <dd className="font-mono-hash mt-1 text-sm font-semibold text-slate-900">
              {formatUsdc(receipt.milestone.amountUsdcUnits)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-xs text-slate-500">Net Developer Payout</dt>
            <dd className="font-mono-hash mt-1 text-sm font-semibold text-emerald-700">
              {formatUsdc(receipt.payoutPreview.netDevPayout)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-xs text-slate-500">Platform Fee (1.5%)</dt>
            <dd className="font-mono-hash mt-1 text-sm font-medium text-slate-700">
              {formatUsdc(receipt.payoutPreview.platformFee)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-xs text-slate-500">Client Remainder Refund</dt>
            <dd className="font-mono-hash mt-1 text-sm font-medium text-slate-700">
              {formatUsdc(receipt.payoutPreview.clientRefund)}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-slate-900">
          Cryptographic Commitments & Signature
        </h2>
        <dl className="mt-4 space-y-3 text-xs">
          <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-2 sm:flex-row">
            <dt className="font-medium text-slate-500">Git Commit SHA</dt>
            <dd className="font-mono-hash break-all text-slate-900">{receipt.commitSha}</dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-2 sm:flex-row">
            <dt className="font-medium text-slate-500">Spec Hash (SHA-256)</dt>
            <dd className="font-mono-hash break-all text-slate-900">{receipt.milestone.specHash}</dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-2 sm:flex-row">
            <dt className="font-medium text-slate-500">Public Tests Hash</dt>
            <dd className="font-mono-hash break-all text-slate-900">
              {receipt.milestone.publicTestsHash}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-2 sm:flex-row">
            <dt className="font-medium text-slate-500">Hidden Tests Hash</dt>
            <dd className="font-mono-hash break-all text-slate-900">
              {receipt.milestone.hiddenTestsHash}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-2 sm:flex-row">
            <dt className="font-medium text-slate-500">Receipt Nonce</dt>
            <dd className="font-mono-hash text-slate-900">{receipt.receiptNonce ?? "N/A"}</dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-2 sm:flex-row">
            <dt className="font-medium text-slate-500">Referee EIP-712 Signature</dt>
            <dd className="font-mono-hash break-all text-slate-900">
              {receipt.refereeSignature ?? "Not signed"}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 sm:flex-row">
            <dt className="font-medium text-slate-500">On-Chain Settlement Tx</dt>
            <dd className="font-mono-hash text-slate-900">
              {receipt.txHash ? (
                <a
                  href={baseScanTxUrl(receipt.txHash, receipt.escrow.chainId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                >
                  {truncateHex(receipt.txHash, 12, 10)} <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                "Pending on-chain submission"
              )}
            </dd>
          </div>
        </dl>
      </Card>

      {receipt.sanitizedLog && (
        <Card>
          <h2 className="text-base font-semibold text-slate-900">Sanitized Execution Log</h2>
          <pre className="font-mono-hash mt-3 max-h-80 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 text-xs text-slate-100">
            {receipt.sanitizedLog}
          </pre>
        </Card>
      )}
    </div>
  );
}

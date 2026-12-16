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
      <Card className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-blue-600 via-sky-400 to-blue-600"
        />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone={passed ? "emerald" : "rose"}>{receipt.status}</Badge>
              <Badge tone="blue">Chain {receipt.escrow.chainId}</Badge>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              {receipt.milestone.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Repository:{" "}
              <span className="font-mono-hash font-medium text-slate-950 dark:text-white">
                {receipt.escrow.repoFullName}
              </span>{" "}
              &middot; PR #{receipt.prNumber}
            </p>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-3 text-right dark:border-blue-500/30 dark:bg-obsidian-950/90">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Deterministic Score
            </p>
            <p className="font-mono-hash mt-0.5 text-2xl font-bold text-blue-700 dark:text-sky-300">
              {receipt.scoreBps ?? 0}{" "}
              <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                / 10000 bps
              </span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Minimum Floor: {formatBpsPercent(receipt.milestone.minFloorBps)}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3 text-sm dark:border-blue-500/25 dark:bg-obsidian-950/75">
          {hasSignature ? (
            <>
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span className="text-slate-800 dark:text-slate-200">
                ECDSA Verification Receipt signed by authorized Technical Referee.
              </span>
            </>
          ) : (
            <>
              <ShieldAlert
                className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span className="text-slate-800 dark:text-slate-200">
                No payout receipt signature issued (score below floor or run incomplete).
              </span>
            </>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">
          Weighted USDC Payout Breakdown
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-3 dark:border-blue-500/20 dark:bg-obsidian-950/75">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Milestone Principal</dt>
            <dd className="font-mono-hash mt-1 text-sm font-semibold text-slate-950 dark:text-white">
              {formatUsdc(receipt.milestone.amountUsdcUnits)}
            </dd>
          </div>
          <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-3 dark:border-blue-500/20 dark:bg-obsidian-950/75">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Net Developer Payout</dt>
            <dd className="font-mono-hash mt-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              {formatUsdc(receipt.payoutPreview.netDevPayout)}
            </dd>
          </div>
          <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-3 dark:border-blue-500/20 dark:bg-obsidian-950/75">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Platform Fee (1.5%)</dt>
            <dd className="font-mono-hash mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
              {formatUsdc(receipt.payoutPreview.platformFee)}
            </dd>
          </div>
          <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-3 dark:border-blue-500/20 dark:bg-obsidian-950/75">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Client Remainder Refund</dt>
            <dd className="font-mono-hash mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
              {formatUsdc(receipt.payoutPreview.clientRefund)}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">
          Cryptographic Commitments & Signature
        </h2>
        <dl className="mt-4 space-y-3 text-xs">
          <div className="flex flex-col justify-between gap-1 border-b border-blue-100 pb-2 sm:flex-row dark:border-blue-500/15">
            <dt className="font-medium text-slate-500 dark:text-slate-400">Git Commit SHA</dt>
            <dd className="font-mono-hash break-all text-slate-950 dark:text-slate-100">
              {receipt.commitSha}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-blue-100 pb-2 sm:flex-row dark:border-blue-500/15">
            <dt className="font-medium text-slate-500 dark:text-slate-400">Spec Hash (SHA-256)</dt>
            <dd className="font-mono-hash break-all text-slate-950 dark:text-slate-100">
              {receipt.milestone.specHash}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-blue-100 pb-2 sm:flex-row dark:border-blue-500/15">
            <dt className="font-medium text-slate-500 dark:text-slate-400">Public Tests Hash</dt>
            <dd className="font-mono-hash break-all text-slate-950 dark:text-slate-100">
              {receipt.milestone.publicTestsHash}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-blue-100 pb-2 sm:flex-row dark:border-blue-500/15">
            <dt className="font-medium text-slate-500 dark:text-slate-400">Hidden Tests Hash</dt>
            <dd className="font-mono-hash break-all text-slate-950 dark:text-slate-100">
              {receipt.milestone.hiddenTestsHash}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-blue-100 pb-2 sm:flex-row dark:border-blue-500/15">
            <dt className="font-medium text-slate-500 dark:text-slate-400">Receipt Nonce</dt>
            <dd className="font-mono-hash text-slate-950 dark:text-slate-100">
              {receipt.receiptNonce ?? "N/A"}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 border-b border-blue-100 pb-2 sm:flex-row dark:border-blue-500/15">
            <dt className="font-medium text-slate-500 dark:text-slate-400">
              Referee EIP-712 Signature
            </dt>
            <dd className="font-mono-hash break-all text-slate-950 dark:text-slate-100">
              {receipt.refereeSignature ?? "Not signed"}
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1 sm:flex-row">
            <dt className="font-medium text-slate-500 dark:text-slate-400">
              On-Chain Settlement Tx
            </dt>
            <dd className="font-mono-hash text-slate-950 dark:text-slate-100">
              {receipt.txHash ? (
                <a
                  href={baseScanTxUrl(receipt.txHash, receipt.escrow.chainId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline dark:text-sky-400"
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
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">
            Sanitized Execution Log
          </h2>
          <pre className="font-mono-hash mt-3 max-h-80 overflow-auto rounded-xl border border-blue-500/25 bg-slate-950 p-4 text-xs text-sky-100">
            {receipt.sanitizedLog}
          </pre>
        </Card>
      )}
    </div>
  );
}

"use client";

import { waitForTransactionReceipt } from "@wagmi/core";
import { ChevronDown, ChevronUp, ExternalLink, Flag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { baseSepolia } from "viem/chains";
import { useAccount, useReadContract, useSwitchChain, useWriteContract } from "wagmi";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useEscrowFunding } from "@/hooks/useEscrowFunding";
import { nexoraApi, type MilestoneDto, type MilestoneStatus } from "@/lib/api";
import {
  erc20Abi,
  ESCROW_CONTRACT_ADDRESS,
  isEscrowContractConfigured,
  nexoraEscrowAbi,
  USDC_CONTRACT_ADDRESS
} from "@/lib/contracts";
import { translateEvmError } from "@/lib/evmErrors";
import { baseScanTxUrl, formatBpsPercent, formatUsdc, truncateHex } from "@/lib/format";
import { wagmiConfig } from "@/lib/wagmiConfig";
import { ArbitrationPanel, type OnchainArbitrationView } from "./ArbitrationPanel";
import { ChallengeCountdown } from "./ChallengeCountdown";
import { FundingStepper } from "./FundingStepper";
import { SplitNegotiator, type OnchainSplitProposalView } from "./SplitNegotiator";

const STATUS_TONE: Record<MilestoneStatus, BadgeTone> = {
  DRAFT: "slate",
  FUNDED: "blue",
  VERIFYING: "amber",
  DISPUTED_NEGOTIATION: "rose",
  ARBITRATION_DEPOSIT: "rose",
  ARBITRATION_ACTIVE: "rose",
  COMPLETED: "emerald",
  REFUNDED: "slate"
};

function padCommitShaToBytes32(sha40: string): `0x${string}` {
  return `0x${"0".repeat(24)}${sha40.toLowerCase()}`;
}

export function MilestoneCard({
  milestone,
  developerWallet,
  chainId,
  isClient,
  isDeveloper,
  onChainUpdated
}: {
  milestone: MilestoneDto;
  developerWallet?: string;
  chainId: number;
  isClient: boolean;
  isDeveloper: boolean;
  onChainUpdated?: () => void;
}) {
  const { address, chainId: walletChainId } = useAccount();
  const { getAccessToken } = useAppAuth();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const funding = useEscrowFunding();
  const [runsExpanded, setRunsExpanded] = useState(true);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [confirmChallengeOpen, setConfirmChallengeOpen] = useState(false);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [syncTxError, setSyncTxError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);

  const contractReadsEnabled =
    isEscrowContractConfigured() && Boolean(milestone.onchainMilestoneId);
  const onchainIdBigInt = milestone.onchainMilestoneId
    ? BigInt(milestone.onchainMilestoneId)
    : 0n;

  const splitProposalQuery = useReadContract({
    address: ESCROW_CONTRACT_ADDRESS,
    abi: nexoraEscrowAbi,
    functionName: "getSplitProposal",
    args: [onchainIdBigInt],
    query: { enabled: contractReadsEnabled }
  });

  const arbitrationStateQuery = useReadContract({
    address: ESCROW_CONTRACT_ADDRESS,
    abi: nexoraEscrowAbi,
    functionName: "getArbitrationState",
    args: [onchainIdBigInt],
    query: { enabled: contractReadsEnabled }
  });

  const allowanceQuery = useReadContract({
    address: USDC_CONTRACT_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: address ? [address, ESCROW_CONTRACT_ADDRESS] : undefined,
    query: { enabled: Boolean(address) && isEscrowContractConfigured() }
  });

  const passingSignedRun = milestone.refereeRuns.find(
    (r) => r.status === "PASSED" && r.refereeSignature && r.receiptNonce !== null
  );

  const syncConfirmedTx = async (confirmedHash: `0x${string}`) => {
    setSyncTxError(null);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Authentication token unavailable for tx sync.");
      await nexoraApi.syncMilestoneTx(token, milestone.escrowId, milestone.id, {
        txHash: confirmedHash
      });
      await Promise.all([splitProposalQuery.refetch(), arbitrationStateQuery.refetch()]);
      onChainUpdated?.();
    } catch (err) {
      setSyncTxError(
        err instanceof Error
          ? err.message
          : "Transaction confirmed on-chain, but database sync failed."
      );
    }
  };

  const runContractAction = async (label: string, fn: () => Promise<`0x${string}`>) => {
    setTxError(null);
    setSyncTxError(null);
    if (!isEscrowContractConfigured()) {
      setTxError("Escrow contract address is not deployed on Base Sepolia yet.");
      return;
    }
    if (!milestone.onchainMilestoneId) {
      setTxError("Milestone is not linked to an on-chain milestone ID yet.");
      return;
    }

    setPendingAction(label);
    try {
      if (walletChainId && walletChainId !== baseSepolia.id) {
        await switchChainAsync({ chainId: baseSepolia.id });
      }
      const hash = await fn();
      setTxHash(hash);
      await waitForTransactionReceipt(wagmiConfig, { hash });
      await syncConfirmedTx(hash);
    } catch (err) {
      setTxError(translateEvmError(err));
    } finally {
      setPendingAction(null);
    }
  };

  const ensureAllowanceAndRun = async (
    label: string,
    requiredDeposit: bigint,
    fn: () => Promise<`0x${string}`>
  ) => {
    setTxError(null);
    setSyncTxError(null);
    if (!isEscrowContractConfigured() || !milestone.onchainMilestoneId) {
      setTxError("Escrow contract address or milestone ID is not configured yet.");
      return;
    }
    setPendingAction(label);
    try {
      if (walletChainId && walletChainId !== baseSepolia.id) {
        await switchChainAsync({ chainId: baseSepolia.id });
      }
      const allowance = allowanceQuery.data ?? 0n;
      if (allowance < requiredDeposit) {
        const approveHash = await writeContractAsync({
          address: USDC_CONTRACT_ADDRESS,
          abi: erc20Abi,
          functionName: "approve",
          args: [ESCROW_CONTRACT_ADDRESS, requiredDeposit]
        });
        await waitForTransactionReceipt(wagmiConfig, { hash: approveHash });
        await allowanceQuery.refetch();
      }
      const hash = await fn();
      setTxHash(hash);
      await waitForTransactionReceipt(wagmiConfig, { hash });
      await syncConfirmedTx(hash);
    } catch (err) {
      setTxError(translateEvmError(err));
    } finally {
      setPendingAction(null);
    }
  };

  const deadlinePassed = new Date(milestone.deadlineAt).getTime() <= Date.now();
  const challengeElapsed =
    milestone.challengeDeadlineAt !== null &&
    new Date(milestone.challengeDeadlineAt).getTime() <= Date.now();

  const rawProposal = splitProposalQuery.data as
    | { proposer: string; devBps: bigint; clientBps: bigint; active: boolean }
    | undefined;
  const activeProposal: OnchainSplitProposalView | null = rawProposal
    ? {
        proposer: rawProposal.proposer,
        devBps: Number(rawProposal.devBps),
        clientBps: Number(rawProposal.clientBps),
        active: rawProposal.active
      }
    : null;

  const rawArb = arbitrationStateQuery.data as
    | {
        requiredDeposit: bigint;
        depositDeadline: bigint;
        firstDepositor: string;
        clientDeposited: boolean;
        devDeposited: boolean;
      }
    | undefined;
  const arbitrationState: OnchainArbitrationView | null = rawArb
    ? {
        requiredDeposit: rawArb.requiredDeposit,
        depositDeadline: Number(rawArb.depositDeadline),
        firstDepositor: rawArb.firstDepositor,
        clientDeposited: rawArb.clientDeposited,
        devDeposited: rawArb.devDeposited
      }
    : null;

  const isParticipant = isClient || isDeveloper;

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-lg font-semibold text-slate-950 dark:text-white">
              {milestone.title}
            </h3>
            <Badge tone={STATUS_TONE[milestone.status]}>{milestone.status}</Badge>
            {milestone.status === "VERIFYING" && milestone.challengeDeadlineAt && (
              <ChallengeCountdown
                label="Challenge Window"
                target={milestone.challengeDeadlineAt}
                tone="amber"
              />
            )}
            {milestone.status === "DISPUTED_NEGOTIATION" && milestone.negotiationDeadlineAt && (
              <ChallengeCountdown
                label="Negotiation Window"
                target={milestone.negotiationDeadlineAt}
                tone="rose"
              />
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Deadline: {new Date(milestone.deadlineAt).toLocaleString()} &middot; Min Floor:{" "}
            {formatBpsPercent(milestone.minFloorBps)} &middot; Challenge Window:{" "}
            {Math.round(milestone.challengeWindowSec / 3600)}h
          </p>
        </div>

        <div className="text-right">
          <p className="font-mono-hash text-lg font-semibold text-blue-700 dark:text-sky-300">
            {formatUsdc(milestone.amountUsdcUnits)}
          </p>
          {milestone.onchainMilestoneId && (
            <p className="font-mono-hash text-xs text-slate-500 dark:text-slate-400">
              On-Chain ID #{milestone.onchainMilestoneId}
            </p>
          )}
        </div>
      </div>

      <dl className="grid gap-3 rounded-xl border border-blue-200/70 bg-blue-50/45 p-3.5 text-xs sm:grid-cols-3 dark:border-blue-500/20 dark:bg-obsidian-950/80">
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Spec Hash</dt>
          <dd
            className="font-mono-hash mt-0.5 text-slate-900 dark:text-slate-100"
            title={milestone.specHash}
          >
            {truncateHex(milestone.specHash, 10, 8)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Public Tests Hash</dt>
          <dd
            className="font-mono-hash mt-0.5 text-slate-900 dark:text-slate-100"
            title={milestone.publicTestsHash}
          >
            {truncateHex(milestone.publicTestsHash, 10, 8)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Hidden Tests Hash</dt>
          <dd
            className="font-mono-hash mt-0.5 text-slate-900 dark:text-slate-100"
            title={milestone.hiddenTestsHash}
          >
            {truncateHex(milestone.hiddenTestsHash, 10, 8)}
          </dd>
        </div>
      </dl>

      {/* Layer 0: Fund Draft Milestone On-Chain */}
      {isClient && milestone.status === "DRAFT" && developerWallet && (
        <FundingStepper
          milestoneTitle={milestone.title}
          amountUsdcUnits={BigInt(milestone.amountUsdcUnits)}
          developerWallet={developerWallet}
          chainId={chainId}
          step={funding.step}
          approveTxHash={funding.approveTxHash}
          fundTxHash={funding.fundTxHash}
          errorMessage={funding.errorMessage}
          needsApproval={funding.currentAllowance < BigInt(milestone.amountUsdcUnits)}
          onStartFunding={async () => {
            const fundedHash = await funding.executeFunding({
              developerWallet: developerWallet as `0x${string}`,
              amountUsdcUnits: BigInt(milestone.amountUsdcUnits),
              minFloorBps: milestone.minFloorBps,
              challengeWindowSec: milestone.challengeWindowSec,
              deadlineUnixSec: Math.floor(new Date(milestone.deadlineAt).getTime() / 1000),
              specHash: milestone.specHash as `0x${string}`,
              publicTestsHash: milestone.publicTestsHash as `0x${string}`,
              hiddenTestsHash: milestone.hiddenTestsHash as `0x${string}`
            });
            if (fundedHash) {
              setTxHash(fundedHash);
              await syncConfirmedTx(fundedHash);
            }
          }}
        />
      )}

      {/* Layer 1 & Primary Settlement Actions */}
      <div className="flex flex-wrap items-center gap-3">
        {isDeveloper && milestone.status === "FUNDED" && passingSignedRun && (
          <Button
            variant="primary"
            loading={pendingAction === "submitReceipt"}
            onClick={() =>
              void runContractAction("submitReceipt", () =>
                writeContractAsync({
                  address: ESCROW_CONTRACT_ADDRESS,
                  abi: nexoraEscrowAbi,
                  functionName: "submitVerificationReceipt",
                  args: [
                    onchainIdBigInt,
                    padCommitShaToBytes32(passingSignedRun.commitSha),
                    BigInt(passingSignedRun.scoreBps ?? 0),
                    BigInt(passingSignedRun.receiptNonce!),
                    passingSignedRun.refereeSignature as `0x${string}`
                  ]
                })
              )
            }
          >
            Submit Signed Receipt On-Chain
          </Button>
        )}

        {isClient && milestone.status === "VERIFYING" && (
          <>
            <Button
              variant="primary"
              loading={pendingAction === "approveEarly"}
              onClick={() => setConfirmApproveOpen(true)}
            >
              Approve &amp; Release Early
            </Button>
            {!challengeElapsed && (
              <Button
                variant="danger"
                loading={pendingAction === "raiseChallenge"}
                onClick={() => setConfirmChallengeOpen(true)}
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                Flag Dispute
              </Button>
            )}
          </>
        )}

        {milestone.status === "VERIFYING" && challengeElapsed && (
          <Button
            variant="secondary"
            loading={pendingAction === "finalizePayout"}
            onClick={() =>
              void runContractAction("finalizePayout", () =>
                writeContractAsync({
                  address: ESCROW_CONTRACT_ADDRESS,
                  abi: nexoraEscrowAbi,
                  functionName: "finalizePayout",
                  args: [onchainIdBigInt]
                })
              )
            }
          >
            Finalize Payout (Window Elapsed)
          </Button>
        )}

        {isClient && milestone.status === "FUNDED" && deadlinePassed && (
          <Button
            variant="secondary"
            loading={pendingAction === "claimRefund"}
            onClick={() =>
              void runContractAction("claimRefund", () =>
                writeContractAsync({
                  address: ESCROW_CONTRACT_ADDRESS,
                  abi: nexoraEscrowAbi,
                  functionName: "claimDeadlineRefund",
                  args: [onchainIdBigInt]
                })
              )
            }
          >
            Claim Expired Deadline Refund
          </Button>
        )}
      </div>

      {/* Layer 2: Mutual Split Negotiation (FUNDED, VERIFYING, DISPUTED_NEGOTIATION) */}
      <SplitNegotiator
        milestoneStatus={milestone.status}
        amountUsdcUnits={BigInt(milestone.amountUsdcUnits)}
        activeWallet={address ?? null}
        isParticipant={isParticipant}
        activeProposal={activeProposal}
        busy={pendingAction === "proposeSplit" || pendingAction === "acceptSplit"}
        onProposeSplit={async (devBps, clientBps) => {
          await runContractAction("proposeSplit", () =>
            writeContractAsync({
              address: ESCROW_CONTRACT_ADDRESS,
              abi: nexoraEscrowAbi,
              functionName: "proposeSplit",
              args: [onchainIdBigInt, BigInt(devBps), BigInt(clientBps)]
            })
          );
        }}
        onAcceptSplit={async () => {
          await runContractAction("acceptSplit", () =>
            writeContractAsync({
              address: ESCROW_CONTRACT_ADDRESS,
              abi: nexoraEscrowAbi,
              functionName: "acceptSplit",
              args: [onchainIdBigInt]
            })
          );
        }}
        onPinEvidence={async (summary, proposedDevBps) => {
          const token = await getAccessToken();
          if (!token) return null;
          const res = await nexoraApi.pinDisputeEvidence(token, milestone.id, {
            summary,
            proposedDevBps
          });
          return res.dispute.rulingEvidenceHash;
        }}
      />

      {/* Layer 3: Skin-in-the-Game Arbitration Deposit */}
      <ArbitrationPanel
        milestoneStatus={milestone.status}
        amountUsdcUnits={BigInt(milestone.amountUsdcUnits)}
        activeWallet={address ?? null}
        isParticipant={isParticipant}
        arbitrationState={arbitrationState}
        busy={
          pendingAction === "escalate" ||
          pendingAction === "matchDeposit" ||
          pendingAction === "defaultWin"
        }
        onEscalate={async (requiredDeposit) => {
          await ensureAllowanceAndRun("escalate", requiredDeposit, () =>
            writeContractAsync({
              address: ESCROW_CONTRACT_ADDRESS,
              abi: nexoraEscrowAbi,
              functionName: "escalateToArbitration",
              args: [onchainIdBigInt]
            })
          );
        }}
        onMatchDeposit={async (requiredDeposit) => {
          await ensureAllowanceAndRun("matchDeposit", requiredDeposit, () =>
            writeContractAsync({
              address: ESCROW_CONTRACT_ADDRESS,
              abi: nexoraEscrowAbi,
              functionName: "matchArbitrationDeposit",
              args: [onchainIdBigInt]
            })
          );
        }}
        onClaimDefaultWin={async () => {
          await runContractAction("defaultWin", () =>
            writeContractAsync({
              address: ESCROW_CONTRACT_ADDRESS,
              abi: nexoraEscrowAbi,
              functionName: "claimArbitrationDefaultWin",
              args: [onchainIdBigInt]
            })
          );
        }}
      />

      {txError && <ErrorAlert title="Contract Call Failed" message={txError} />}

      {syncTxError && txHash && (
        <div className="space-y-2">
          <ErrorAlert title="Database Sync Pending" message={syncTxError} />
          <Button variant="secondary" onClick={() => void syncConfirmedTx(txHash)}>
            Retry Sync Tx
          </Button>
        </div>
      )}

      {txHash && (
        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <span>Transaction submitted:</span>
          <a
            href={baseScanTxUrl(txHash, chainId)}
            target="_blank"
            rel="noreferrer"
            className="font-mono-hash inline-flex items-center gap-1 underline"
          >
            {truncateHex(txHash, 10, 8)} <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      {/* Collapsible Referee Run History */}
      <div className="border-t border-blue-200/70 pt-4 dark:border-blue-500/20">
        <button
          type="button"
          onClick={() => setRunsExpanded((v) => !v)}
          className="flex w-full items-center justify-between text-left text-sm font-medium text-slate-900 dark:text-slate-100"
        >
          <span>Referee Runs ({milestone.refereeRuns.length})</span>
          {runsExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {runsExpanded && (
          <div className="mt-3 space-y-2">
            {milestone.refereeRuns.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No PR or commit submissions verified yet. Push code to trigger the Technical Referee.
              </p>
            ) : (
              milestone.refereeRuns.map((run) => (
                <div
                  key={run.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/70 bg-blue-50/35 px-3 py-2 text-xs dark:border-blue-500/20 dark:bg-obsidian-950/75"
                >
                  <div className="flex items-center gap-2.5">
                    <Badge
                      tone={
                        run.status === "PASSED"
                          ? "emerald"
                          : run.status === "FAILED" || run.status === "TIMEOUT"
                            ? "rose"
                            : "blue"
                      }
                    >
                      {run.status}
                    </Badge>
                    <span className="font-mono-hash text-slate-700 dark:text-slate-300">
                      {run.commitSha.slice(0, 10)}
                    </span>
                    {run.scoreBps !== null && (
                      <span className="font-medium text-slate-950 dark:text-white">
                        {run.scoreBps} / 10000 bps ({formatBpsPercent(run.scoreBps)})
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/receipts/${run.id}`}
                    className="font-medium text-blue-700 hover:underline dark:text-sky-400"
                  >
                    View Receipt &rarr;
                  </Link>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Confirmation Modals */}
      <ConfirmModal
        open={confirmApproveOpen}
        title="Confirm Early Payout Release"
        confirmLabel="Approve & Release"
        loading={pendingAction === "approveEarly"}
        onConfirm={() => {
          setConfirmApproveOpen(false);
          void runContractAction("approveEarly", () =>
            writeContractAsync({
              address: ESCROW_CONTRACT_ADDRESS,
              abi: nexoraEscrowAbi,
              functionName: "approveEarly",
              args: [onchainIdBigInt]
            })
          );
        }}
        onCancel={() => setConfirmApproveOpen(false)}
      >
        <p>
          You are waiving the remaining challenge window and releasing USDC based on the verified
          score ({milestone.verifiedScoreBps ?? 0} bps). This action is irreversible.
        </p>
      </ConfirmModal>

      <ConfirmModal
        open={confirmChallengeOpen}
        title="Flag Dispute & Open Negotiation Window"
        confirmLabel="Raise Challenge"
        loading={pendingAction === "raiseChallenge"}
        onConfirm={() => {
          setConfirmChallengeOpen(false);
          void runContractAction("raiseChallenge", () =>
            writeContractAsync({
              address: ESCROW_CONTRACT_ADDRESS,
              abi: nexoraEscrowAbi,
              functionName: "raiseChallenge",
              args: [onchainIdBigInt]
            })
          );
        }}
        onCancel={() => setConfirmChallengeOpen(false)}
      >
        <p>
          Flagging a dispute freezes automatic release and opens a 72-hour Layer 2 Mutual
          Settlement Negotiation window.
        </p>
      </ConfirmModal>
    </Card>
  );
}

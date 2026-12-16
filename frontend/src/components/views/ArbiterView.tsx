"use client";

import { useQuery } from "@tanstack/react-query";
import { waitForTransactionReceipt } from "@wagmi/core";
import { useState } from "react";
import { baseSepolia } from "viem/chains";
import { useAccount, useReadContract, useSwitchChain, useWriteContract } from "wagmi";
import { ArbiterPanel } from "@/components/arbiter/ArbiterPanel";
import { Web3Frame } from "@/components/layout/Web3Frame";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useAuthSync } from "@/hooks/useAuthSync";
import { nexoraApi } from "@/lib/api";
import {
  ESCROW_CONTRACT_ADDRESS,
  isEscrowContractConfigured,
  nexoraEscrowAbi
} from "@/lib/contracts";
import { translateEvmError } from "@/lib/evmErrors";
import { wagmiConfig } from "@/lib/wagmiConfig";

function ArbiterContent() {
  const { ready, authenticated, login, getAccessToken, authUnavailableMessage } = useAppAuth();
  const { address, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { syncedUser, isSyncing, isSynced, syncError, retrySync } = useAuthSync();
  const { writeContractAsync } = useWriteContract();
  const [busyMilestoneId, setBusyMilestoneId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isArbiterRole = syncedUser?.role === "ARBITER";

  const queueQuery = useQuery({
    queryKey: ["arbiter-queue", syncedUser?.id],
    enabled: ready && authenticated && isSynced && isArbiterRole,
    queryFn: async () => {
      const token = await getAccessToken();
      if (!token) throw new Error("Missing authentication token");
      const res = await nexoraApi.getArbiterQueue(token);
      return res.disputes;
    }
  });

  const arbitersQuery = useReadContract({
    address: ESCROW_CONTRACT_ADDRESS,
    abi: nexoraEscrowAbi,
    functionName: "getArbiters",
    query: { enabled: isEscrowContractConfigured() }
  });

  if (ready && !authenticated) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="Technical Arbiter Sign-In Required"
          description="Sign in with your authorized Technical Arbiter Privy account to inspect Layer 4 disputes."
          action={
            <Button variant="primary" onClick={login}>
              Sign in
            </Button>
          }
        />
        {authUnavailableMessage && (
          <ErrorAlert title="Authentication Not Configured" message={authUnavailableMessage} />
        )}
      </div>
    );
  }

  if (authenticated && syncError) {
    return (
      <div className="space-y-3">
        <ErrorAlert title="Profile Sync Failed" message={syncError} />
        <div>
          <Button variant="secondary" onClick={() => void retrySync()}>
            Retry Sync
          </Button>
        </div>
      </div>
    );
  }

  if (authenticated && (isSyncing || !isSynced)) {
    return (
      <Card className="space-y-3">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-24 w-full" />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono-hash text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-sky-400">
          Layer 4 Multisig Console
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
          2-of-3 Technical Arbiter Console
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Review pinned specs, GitHub PR diffs, sanitized Referee logs, and execute binding Layer 4
          basis-point rulings.
        </p>
      </div>

      {queueQuery.isLoading ? (
        <Card className="space-y-3">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-24 w-full" />
        </Card>
      ) : queueQuery.isError ? (
        <ErrorAlert
          title="Could not load arbiter queue"
          message={
            queueQuery.error instanceof Error
              ? queueQuery.error.message
              : "Failed to fetch dispute queue."
          }
        />
      ) : (
        <ArbiterPanel
          disputes={queueQuery.data ?? []}
          arbiters={(arbitersQuery.data as string[] | undefined) ?? []}
          activeWallet={address ?? null}
          isArbiterRole={isArbiterRole}
          busyMilestoneId={busyMilestoneId}
          errorMessage={actionError}
          onInspectVault={async (milestoneId) => {
            const token = await getAccessToken();
            if (!token) throw new Error("Missing authentication token");
            const res = await nexoraApi.getArbiterVaultSource(token, milestoneId);
            return res.vault;
          }}
          onPinRulingEvidence={async (milestoneId, summary, proposedDevBps) => {
            const token = await getAccessToken();
            if (!token) throw new Error("Missing authentication token");
            const res = await nexoraApi.pinDisputeEvidence(token, milestoneId, {
              summary,
              proposedDevBps
            });
            if (!res.dispute.rulingEvidenceHash) {
              throw new Error("Backend did not return a rulingEvidenceHash");
            }
            return res.dispute.rulingEvidenceHash;
          }}
          onSubmitRuling={async ({
            milestoneId,
            onchainMilestoneId,
            devBps,
            clientBps,
            rulingEvidenceHash
          }) => {
            setActionError(null);
            if (!isEscrowContractConfigured()) {
              setActionError("Escrow contract address is not deployed on Base Sepolia yet.");
              return;
            }
            setBusyMilestoneId(milestoneId);
            try {
              if (chainId && chainId !== baseSepolia.id) {
                await switchChainAsync({ chainId: baseSepolia.id });
              }
              const hash = await writeContractAsync({
                address: ESCROW_CONTRACT_ADDRESS,
                abi: nexoraEscrowAbi,
                functionName: "submitArbiterRuling",
                args: [
                  BigInt(onchainMilestoneId),
                  BigInt(devBps),
                  BigInt(clientBps),
                  rulingEvidenceHash
                ]
              });
              await waitForTransactionReceipt(wagmiConfig, { hash });
              const escrowItem = (queueQuery.data ?? []).find((d) => d.milestoneId === milestoneId);
              if (escrowItem) {
                const token = await getAccessToken();
                if (token) {
                  await nexoraApi.syncMilestoneTx(token, escrowItem.escrow.id, milestoneId, {
                    txHash: hash
                  });
                }
              }
              await queueQuery.refetch();
            } catch (err) {
              setActionError(translateEvmError(err));
            } finally {
              setBusyMilestoneId(null);
            }
          }}
        />
      )}
    </div>
  );
}

export default function ArbiterView() {
  return (
    <Web3Frame>
      <ArbiterContent />
    </Web3Frame>
  );
}

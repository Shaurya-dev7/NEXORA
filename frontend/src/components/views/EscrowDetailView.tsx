"use client";

import Link from "next/link";
import { useAccount } from "wagmi";
import { MilestoneCard } from "@/components/escrow/MilestoneCard";
import { Web3Frame } from "@/components/layout/Web3Frame";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useAuthSync } from "@/hooks/useAuthSync";
import { useEscrowDetail } from "@/hooks/useEscrows";
import { truncateHex } from "@/lib/format";

function EscrowDetailContent({ escrowId }: { escrowId: string }) {
  const { ready, authenticated, login, user, authUnavailableMessage } = useAppAuth();
  const { address } = useAccount();
  const { isSyncing, isSynced, syncError, retrySync } = useAuthSync();
  const detailQuery = useEscrowDetail(escrowId);

  const activeWallet = (address ?? user?.wallet?.address ?? "").toLowerCase();

  if (ready && !authenticated) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="Authentication required"
          description="Sign in with Privy to view this escrow's milestones and on-chain status."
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

  if ((authenticated && (isSyncing || !isSynced)) || detailQuery.isLoading) {
    return (
      <Card className="space-y-4">
        <Skeleton className="h-7 w-1/3" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-32 w-full" />
      </Card>
    );
  }

  if (detailQuery.isError) {
    return (
      <div className="space-y-3">
        <ErrorAlert
          title="Could not load escrow details"
          message={
            detailQuery.error instanceof Error
              ? detailQuery.error.message
              : "Failed to load escrow."
          }
        />
        <div>
          <Button variant="secondary" onClick={() => void detailQuery.refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const escrow = detailQuery.data;
  if (!escrow) {
    return (
      <EmptyState
        title="Escrow not found"
        description="This escrow does not exist or you are not an authorized participant."
        action={
          <Link href="/dashboard">
            <Button variant="secondary">Back to Dashboard</Button>
          </Link>
        }
      />
    );
  }

  const isClient =
    Boolean(activeWallet) &&
    (escrow.client.walletAddress ?? "").toLowerCase() === activeWallet;
  const isDeveloper =
    Boolean(activeWallet) && escrow.developerWallet.toLowerCase() === activeWallet;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/dashboard"
            className="text-xs font-medium text-blue-700 hover:text-blue-800 dark:text-sky-400 dark:hover:text-sky-300"
          >
            &larr; Back to Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-mono-hash text-2xl font-bold text-slate-950 dark:text-white">
              {escrow.repoFullName}
            </h1>
            <Badge tone="blue">Chain {escrow.chainId}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Client:{" "}
            <span className="font-mono-hash text-slate-900 dark:text-slate-100">
              {escrow.client.walletAddress ? truncateHex(escrow.client.walletAddress) : "Pending"}
            </span>{" "}
            &middot; Developer:{" "}
            <span className="font-mono-hash text-slate-900 dark:text-slate-100">
              {truncateHex(escrow.developerWallet)}
            </span>
          </p>
        </div>
      </div>

      <div className="space-y-5">
        {escrow.milestones.map((m) => (
          <MilestoneCard
            key={m.id}
            milestone={m}
            developerWallet={escrow.developerWallet}
            chainId={escrow.chainId}
            isClient={isClient}
            isDeveloper={isDeveloper}
            onChainUpdated={() => void detailQuery.refetch()}
          />
        ))}
      </div>
    </div>
  );
}

export default function EscrowDetailView({ escrowId }: { escrowId: string }) {
  return (
    <Web3Frame>
      <EscrowDetailContent escrowId={escrowId} />
    </Web3Frame>
  );
}

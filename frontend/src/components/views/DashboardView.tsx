"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount } from "wagmi";
import { Web3Frame } from "@/components/layout/Web3Frame";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useAuthSync } from "@/hooks/useAuthSync";
import { useEscrowsList } from "@/hooks/useEscrows";
import type { EscrowDto, MilestoneStatus } from "@/lib/api";
import { formatUsdc, truncateHex } from "@/lib/format";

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

function DashboardContent() {
  const { ready, authenticated, login, user, authUnavailableMessage } = useAppAuth();
  const { address } = useAccount();
  const { isSyncing, isSynced, syncError, retrySync } = useAuthSync();
  const escrowsQuery = useEscrowsList();
  const [roleTab, setRoleTab] = useState<"all" | "client" | "developer">("all");

  const activeWallet = (address ?? user?.wallet?.address ?? "").toLowerCase();

  if (ready && !authenticated) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="Sign in to view your escrows"
          description="Authenticate with GitHub, email, or an external wallet to manage client deposits and developer milestones."
          action={
            <Button variant="primary" onClick={login}>
              Sign in with Privy
            </Button>
          }
        />
        {authUnavailableMessage && (
          <ErrorAlert title="Authentication Not Configured" message={authUnavailableMessage} />
        )}
      </div>
    );
  }

  const waitingForSync = authenticated && (isSyncing || (!isSynced && !syncError));

  const filterEscrows = (items: EscrowDto[]) => {
    if (roleTab === "all" || !activeWallet) return items;
    if (roleTab === "client") {
      return items.filter(
        (e) => (e.client.walletAddress ?? "").toLowerCase() === activeWallet
      );
    }
    return items.filter((e) => e.developerWallet.toLowerCase() === activeWallet);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Escrow Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track funded milestones, Referee runs, and Base Sepolia settlements.
          </p>
        </div>

        <Link href="/escrows/new">
          <Button variant="primary">+ New Milestone Escrow</Button>
        </Link>
      </div>

      <div role="tablist" aria-label="Filter escrows by role" className="flex gap-2">
        {(
          [
            { id: "all", label: "All Escrows" },
            { id: "client", label: "As Client" },
            { id: "developer", label: "As Developer" }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={roleTab === tab.id}
            onClick={() => setRoleTab(tab.id)}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              roleTab === tab.id
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {(waitingForSync || escrowsQuery.isLoading) && (
        <div className="space-y-4">
          <Card>
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="mt-3 h-4 w-2/3" />
          </Card>
          <Card>
            <Skeleton className="h-6 w-1/4" />
            <Skeleton className="mt-3 h-4 w-1/2" />
          </Card>
        </div>
      )}

      {authenticated && syncError && (
        <div className="space-y-3">
          <ErrorAlert title="Profile Sync Failed" message={syncError} />
          <div>
            <Button variant="secondary" onClick={() => void retrySync()}>
              Retry Sync
            </Button>
          </div>
        </div>
      )}

      {isSynced && escrowsQuery.isError && (
        <div className="space-y-3">
          <ErrorAlert
            title="Could not load escrows"
            message={
              escrowsQuery.error instanceof Error
                ? escrowsQuery.error.message
                : "Failed to communicate with NEXORA API."
            }
          />
          <div>
            <Button variant="secondary" onClick={() => void escrowsQuery.refetch()}>
              Retry
            </Button>
          </div>
        </div>
      )}

      {escrowsQuery.isSuccess && filterEscrows(escrowsQuery.data).length === 0 && (
        <EmptyState
          title="No escrows found"
          description="Create your first milestone escrow or ask a client to invite your Base wallet address."
          action={
            <Link href="/escrows/new">
              <Button variant="primary">Create Milestone Escrow</Button>
            </Link>
          }
        />
      )}

      {escrowsQuery.isSuccess && filterEscrows(escrowsQuery.data).length > 0 && (
        <div className="space-y-4">
          {filterEscrows(escrowsQuery.data).map((escrow) => {
            const totalUnits = escrow.milestones.reduce(
              (acc, m) => acc + BigInt(m.amountUsdcUnits),
              0n
            );
            const firstStatus = escrow.milestones[0]?.status ?? "DRAFT";

            return (
              <Card key={escrow.id} className="transition-colors hover:border-slate-300">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-mono-hash text-base font-semibold text-slate-900">
                        {escrow.repoFullName}
                      </h2>
                      <Badge tone={STATUS_TONE[firstStatus]}>{firstStatus}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Developer:{" "}
                      <span className="font-mono-hash text-slate-700">
                        {truncateHex(escrow.developerWallet)}
                      </span>{" "}
                      &middot; {escrow.milestones.length} milestone(s)
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-mono-hash text-sm font-semibold text-slate-900">
                        {formatUsdc(totalUnits)}
                      </p>
                      <p className="text-xs text-slate-500">Chain {escrow.chainId}</p>
                    </div>
                    <Link href={`/escrows/${escrow.id}`}>
                      <Button variant="secondary">Inspect</Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DashboardView() {
  return (
    <Web3Frame>
      <DashboardContent />
    </Web3Frame>
  );
}

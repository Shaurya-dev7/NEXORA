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
          <p className="font-mono-hash text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-sky-400">
            Base Sepolia Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
            Escrow Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Track funded milestones, Referee runs, and Base Sepolia settlements.
          </p>
        </div>

        <Link href="/escrows/new">
          <Button variant="primary">+ New Milestone Escrow</Button>
        </Link>
      </div>

      {escrowsQuery.isSuccess && escrowsQuery.data.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-blue-200/80 bg-white/85 p-3.5 shadow-sm dark:border-blue-500/20 dark:bg-obsidian-900/80">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Escrows
            </p>
            <p className="font-mono-hash mt-1 text-xl font-bold text-slate-950 dark:text-white">
              {escrowsQuery.data.length}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200/80 bg-white/85 p-3.5 shadow-sm dark:border-blue-500/20 dark:bg-obsidian-900/80">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active / Verifying
            </p>
            <p className="font-mono-hash mt-1 text-xl font-bold text-blue-700 dark:text-sky-300">
              {
                escrowsQuery.data.filter((e) =>
                  e.milestones.some((m) => m.status === "FUNDED" || m.status === "VERIFYING")
                ).length
              }
            </p>
          </div>
          <div className="rounded-xl border border-blue-200/80 bg-white/85 p-3.5 shadow-sm dark:border-blue-500/20 dark:bg-obsidian-900/80">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Disputed
            </p>
            <p className="font-mono-hash mt-1 text-xl font-bold text-amber-700 dark:text-amber-300">
              {
                escrowsQuery.data.filter((e) =>
                  e.milestones.some((m) => m.status.includes("DISPUTED") || m.status.includes("ARBITRATION"))
                ).length
              }
            </p>
          </div>
          <div className="rounded-xl border border-blue-200/80 bg-white/85 p-3.5 shadow-sm dark:border-blue-500/20 dark:bg-obsidian-900/80">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Settled
            </p>
            <p className="font-mono-hash mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-300">
              {
                escrowsQuery.data.filter((e) =>
                  e.milestones.every((m) => m.status === "COMPLETED")
                ).length
              }
            </p>
          </div>
        </div>
      )}

      <div role="tablist" aria-label="Filter escrows by role" className="flex flex-wrap gap-2">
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
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all ${
              roleTab === tab.id
                ? "bg-blue-600 text-white shadow-sm shadow-blue-600/25 dark:bg-blue-500/25 dark:text-sky-300 dark:ring-1 dark:ring-blue-400/50"
                : "border border-blue-200/80 bg-white/85 text-slate-700 hover:border-blue-400 hover:bg-blue-50 dark:border-blue-500/25 dark:bg-obsidian-900/80 dark:text-slate-300 dark:hover:border-blue-400/50 dark:hover:text-white"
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
              <Card
                key={escrow.id}
                className="card-3d-tilt transition-all hover:border-blue-400 dark:hover:border-blue-400/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-mono-hash text-base font-semibold text-slate-950 dark:text-white">
                        {escrow.repoFullName}
                      </h2>
                      <Badge tone={STATUS_TONE[firstStatus]}>{firstStatus}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Developer:{" "}
                      <span className="font-mono-hash text-slate-800 dark:text-slate-200">
                        {truncateHex(escrow.developerWallet)}
                      </span>{" "}
                      &middot; {escrow.milestones.length} milestone(s)
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-mono-hash text-sm font-semibold text-blue-700 dark:text-sky-300">
                        {formatUsdc(totalUnits)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Chain {escrow.chainId}
                      </p>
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

"use client";

import { CreateEscrowForm } from "@/components/escrow/CreateEscrowForm";
import { Web3Frame } from "@/components/layout/Web3Frame";

export default function NewEscrowView() {
  return (
    <Web3Frame>
      <div className="space-y-6">
        <div>
          <p className="font-mono-hash text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-sky-400">
            Vault Initialization
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
            Create Milestone Escrow
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Define objective acceptance tests, encrypt hidden assertions, and lock USDC on Base
            Sepolia.
          </p>
        </div>
        <CreateEscrowForm />
      </div>
    </Web3Frame>
  );
}

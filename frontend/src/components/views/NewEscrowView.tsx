"use client";

import { CreateEscrowForm } from "@/components/escrow/CreateEscrowForm";
import { Web3Frame } from "@/components/layout/Web3Frame";

export default function NewEscrowView() {
  return (
    <Web3Frame>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Create Milestone Escrow
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Define objective acceptance tests, encrypt hidden assertions, and lock USDC on Base
            Sepolia.
          </p>
        </div>
        <CreateEscrowForm />
      </div>
    </Web3Frame>
  );
}

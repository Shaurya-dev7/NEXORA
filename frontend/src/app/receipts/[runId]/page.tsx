import type { Metadata } from "next";
import Link from "next/link";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { VerificationReceiptView } from "@/components/receipt/VerificationReceiptView";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { nexoraApi } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params
}: {
  params: { runId: string };
}): Promise<Metadata> {
  return {
    title: `Verification Receipt ${params.runId.slice(0, 8)} — NEXORA`,
    description:
      "Tamper-evident NEXORA Technical Referee Verification Receipt with SHA-256 commitments and EIP-712 signature."
  };
}

export default async function PublicReceiptPage({
  params
}: {
  params: { runId: string };
}) {
  try {
    const { receipt } = await nexoraApi.getPublicReceipt(params.runId);
    return (
      <>
        <PublicNavbar />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <Link href="/" className="text-xs font-medium text-slate-500 hover:text-slate-900">
                &larr; NEXORA Home
              </Link>
              <span className="font-mono-hash text-xs text-slate-500">Run ID: {receipt.runId}</span>
            </div>
            <VerificationReceiptView receipt={receipt} />
          </div>
        </main>
      </>
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification receipt not found.";
    return (
      <>
        <PublicNavbar />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <EmptyState
            title="Verification Receipt Unavailable"
            description={message}
            action={
              <Link href="/">
                <Button variant="secondary">Return Home</Button>
              </Link>
            }
          />
        </main>
      </>
    );
  }
}

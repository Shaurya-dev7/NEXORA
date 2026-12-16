import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/layout/Footer";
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
      <div className="bg-tech-grid flex min-h-screen flex-col">
        <PublicNavbar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                href="/"
                className="text-xs font-medium text-blue-700 hover:text-blue-800 dark:text-sky-400 dark:hover:text-sky-300"
              >
                &larr; NEXORA Home
              </Link>
              <span className="font-mono-hash text-xs text-slate-500 dark:text-slate-400">
                Run ID: {receipt.runId}
              </span>
            </div>
            <VerificationReceiptView receipt={receipt} />
          </div>
        </main>
        <Footer />
      </div>
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification receipt not found.";
    return (
      <div className="bg-tech-grid flex min-h-screen flex-col">
        <PublicNavbar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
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
        <Footer />
      </div>
    );
  }
}

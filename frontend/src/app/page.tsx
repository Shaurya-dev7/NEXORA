"use client";

import { ArrowRight, CheckCircle2, Lock, Search, Terminal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function HomePage() {
  const router = useRouter();
  const [runId, setRunId] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = runId.trim();
    if (!trimmed) {
      setLookupError("Enter a Referee Run UUID to inspect its public Verification Receipt.");
      return;
    }
    setLookupError(null);
    router.push(`/receipts/${encodeURIComponent(trimmed)}`);
  };

  return (
    <>
      <PublicNavbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="space-y-10 py-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
            <Badge tone="slate">Base Sepolia Testnet &middot; Deterministic v1.0</Badge>
            <h1 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Verify code, not promises. Programmable USDC milestone escrow for software teams.
            </h1>
            <p className="mt-3 max-w-2xl text-base text-slate-600">
              Lock USDC on Base L2, pin specification and encrypted hidden test hashes, verify pull
              requests inside isolated GitHub Actions sandboxes, and settle payouts with EIP-712
              Verification Receipts.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/escrows/new">
                <Button variant="primary">
                  Create Milestone Escrow <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link href="/dashboard">
                <Button variant="secondary">Open Dashboard</Button>
              </Link>
            </div>

            <form onSubmit={handleLookup} className="mt-8 border-t border-slate-200 pt-6">
              <label htmlFor="receiptLookup" className="block text-sm font-medium text-slate-800">
                Verify a Public Verification Receipt
              </label>
              <div className="mt-2 flex max-w-xl flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="receiptLookup"
                    type="text"
                    value={runId}
                    onChange={(e) => {
                      setRunId(e.target.value);
                      if (lookupError) setLookupError(null);
                    }}
                    placeholder="Paste Referee Run UUID (e.g. 55555555-...)"
                    className="font-mono-hash w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <Button type="submit" variant="secondary">
                  Inspect Receipt
                </Button>
              </div>
              {lookupError && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
                  {lookupError}
                </p>
              )}
            </form>
          </section>

          <section className="grid gap-5 md:grid-cols-3">
            <Card>
              <Lock className="h-5 w-5 text-slate-800" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">1. Lock USDC &amp; Pin Hashes</h2>
              <p className="mt-1 text-sm text-slate-600">
                Clients upload public tests and AES-256-GCM encrypted hidden tests, locking exact USDC
                on Base with 1.5% fee transparency.
              </p>
            </Card>

            <Card>
              <Terminal className="h-5 w-5 text-slate-800" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                2. Isolated Offline Referee
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Developer PRs run inside ephemeral containers with outbound network disabled and zero
                exposure of hidden test source code.
              </p>
            </Card>

            <Card>
              <CheckCircle2 className="h-5 w-5 text-slate-800" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                3. EIP-712 Partial Settlement
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Passing runs issue a signed Verification Receipt unlocking full or weighted partial
                payouts after the challenge window.
              </p>
            </Card>
          </section>
        </div>
      </main>
    </>
  );
}

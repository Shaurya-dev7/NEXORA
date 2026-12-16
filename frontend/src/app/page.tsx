"use client";

import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Gavel,
  Lock,
  Scale,
  Search,
  ShieldCheck,
  Terminal,
  Timer
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Hero3DStage } from "@/components/home/Hero3DStage";
import { Footer } from "@/components/layout/Footer";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const PROTOCOL_METRICS = [
  { label: "Scoring Precision", value: "10,000 bps", detail: "Exact BigInt integer math" },
  { label: "Protocol Fee", value: "1.50%", detail: "Charged on released funds only" },
  { label: "Challenge Window", value: "24h – 7d", detail: "48h default permissionless claim" },
  { label: "Hidden Vault", value: "AES-256-GCM", detail: "Zero source exposure to PRs" },
  { label: "Admin Withdrawal", value: "0 Keys", detail: "Non-custodial Base L2 vault" }
];

const CORE_STEPS = [
  {
    step: "01",
    icon: Lock,
    title: "1. Lock USDC & Pin Hashes",
    description:
      "Clients upload public tests and AES-256-GCM encrypted hidden tests, locking exact USDC on Base with 1.5% fee transparency."
  },
  {
    step: "02",
    icon: Terminal,
    title: "2. Isolated Offline Referee",
    description:
      "Developer PRs run inside ephemeral containers with outbound network disabled and zero exposure of hidden test source code."
  },
  {
    step: "03",
    icon: CheckCircle2,
    title: "3. EIP-712 Partial Settlement",
    description:
      "Passing runs issue a signed Verification Receipt unlocking full or weighted partial payouts after the challenge window."
  }
];

const DISPUTE_LAYERS = [
  {
    layer: "Layer 1",
    icon: Timer,
    title: "Challenge Window",
    summary:
      "Configurable 24h–7d review timer starts when a valid EIP-712 receipt lands on-chain. Anyone can finalize payout after expiry so clients cannot ghost developers."
  },
  {
    layer: "Layer 2",
    icon: Scale,
    title: "Mutual Split Negotiation",
    summary:
      "Available in FUNDED, VERIFYING, or DISPUTED states. Either party proposes a basis-point split summing to 10,000 bps and settles atomically with 0 arbitration fee."
  },
  {
    layer: "Layer 3",
    icon: Coins,
    title: "Skin-in-the-Game Stake",
    summary:
      "Escalation requires a clamped 5% deposit (25–250 USDC). The counterparty has 48 hours to match the stake or forfeit 100% by default."
  },
  {
    layer: "Layer 4",
    icon: Gavel,
    title: "2-of-3 Arbiter Multisig",
    summary:
      "Technical arbiters inspect pinned hashes, Git diffs, and decrypted vault assertions to execute an immutable on-chain split ruling."
  }
];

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
    <div className="bg-tech-grid flex min-h-screen flex-col">
      <PublicNavbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <div className="space-y-16">
          {/* Hero Section */}
          <section className="relative overflow-hidden rounded-3xl border border-blue-200/90 bg-white/85 p-6 shadow-light-card backdrop-blur-xl sm:p-10 lg:p-12 dark:border-blue-500/25 dark:bg-obsidian-900/80 dark:shadow-blue-card">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-500/15 blur-3xl dark:bg-blue-600/25"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-sky-400/15 blur-3xl dark:bg-sky-500/15"
            />

            <div className="relative grid items-center gap-10 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <div className="inline-flex flex-wrap items-center gap-2">
                  <Badge tone="blue">Base Sepolia Testnet &middot; Deterministic v1.0</Badge>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300/70 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-800 dark:border-blue-500/30 dark:bg-blue-950/60 dark:text-sky-300">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Non-Custodial USDC Vault
                  </span>
                </div>

                <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.08] dark:text-white">
                  Verify code,{" "}
                  <span className="bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 bg-clip-text text-transparent dark:from-blue-400 dark:via-sky-300 dark:to-blue-500">
                    not promises.
                  </span>{" "}
                  Programmable USDC milestone escrow for software teams.
                </h1>

                <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                  Lock USDC on Base L2, pin specification and encrypted hidden test hashes, verify
                  pull requests inside isolated GitHub Actions sandboxes, and settle payouts with
                  EIP-712 Verification Receipts.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link href="/escrows/new">
                    <Button variant="primary" className="px-5 py-2.5">
                      Create Milestone Escrow <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link href="/dashboard">
                    <Button variant="secondary" className="px-5 py-2.5">
                      Open Dashboard
                    </Button>
                  </Link>
                </div>

                {/* Public Receipt Lookup */}
                <form
                  onSubmit={handleLookup}
                  className="mt-4 rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 dark:border-blue-500/25 dark:bg-obsidian-950/75"
                >
                  <label
                    htmlFor="receiptLookup"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-blue-900 dark:text-sky-300"
                  >
                    Verify a Public Verification Receipt
                  </label>
                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-blue-600 dark:text-sky-400"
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
                        className="font-mono-hash w-full rounded-lg border border-blue-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-blue-500/30 dark:bg-obsidian-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400"
                      />
                    </div>
                    <Button type="submit" variant="secondary">
                      Inspect Receipt
                    </Button>
                  </div>
                  {lookupError && (
                    <p
                      role="alert"
                      className="mt-2 text-xs font-medium text-rose-700 dark:text-rose-400"
                    >
                      {lookupError}
                    </p>
                  )}
                </form>
              </div>

              {/* Interactive 3D Blockchain Stage */}
              <div className="lg:col-span-5">
                <Hero3DStage />
              </div>
            </div>
          </section>

          {/* Protocol Telemetry Strip */}
          <section
            aria-label="Protocol guarantees"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
          >
            {PROTOCOL_METRICS.map((metric) => (
              <div
                key={metric.label}
                className="rounded-xl border border-blue-200/80 bg-white/80 p-4 backdrop-blur-sm transition-colors hover:border-blue-400/80 dark:border-blue-500/20 dark:bg-obsidian-900/75 dark:hover:border-blue-400/50"
              >
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {metric.label}
                </p>
                <p className="font-mono-hash mt-1 text-lg font-bold text-blue-700 dark:text-sky-300">
                  {metric.value}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {metric.detail}
                </p>
              </div>
            ))}
          </section>

          {/* How It Works — 3D Perspective Cards */}
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono-hash text-xs font-semibold uppercase tracking-[0.18em] text-blue-700 dark:text-sky-400">
                  Execution Pipeline
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
                  Deterministic settlement in three cryptographic steps
                </h2>
              </div>
              <Link
                href="/escrows/new"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 dark:text-sky-400 dark:hover:text-sky-300"
              >
                Configure your first milestone <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {CORE_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="card-3d-tilt group relative overflow-hidden rounded-2xl border border-blue-200/90 bg-white/90 p-6 shadow-light-card dark:border-blue-500/25 dark:bg-obsidian-900/85 dark:shadow-blue-card"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-blue-500/70 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    />
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 transition-colors group-hover:bg-blue-600 group-hover:text-white dark:border-blue-500/30 dark:bg-blue-950/80 dark:text-sky-300 dark:group-hover:bg-blue-600 dark:group-hover:text-white">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-mono-hash text-xs font-bold text-blue-600/70 dark:text-sky-400/70">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4-Layer Dispute Resolution Ladder */}
          <section
            id="ladder"
            className="rounded-3xl border border-blue-200/90 bg-white/85 p-6 shadow-light-card sm:p-10 dark:border-blue-500/25 dark:bg-obsidian-900/80 dark:shadow-blue-card"
          >
            <div className="max-w-2xl">
              <p className="font-mono-hash text-xs font-semibold uppercase tracking-[0.18em] text-blue-700 dark:text-sky-400">
                Game-Theoretic Protection
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
                The 4-Layer Dispute Resolution Ladder
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Built to eliminate client ghosting, zero-cost griefing, and opaque middlemen. Every
                escalation step is enforced on-chain on Base L2.
              </p>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {DISPUTE_LAYERS.map((entry) => {
                const Icon = entry.icon;
                return (
                  <div
                    key={entry.layer}
                    className="card-3d-tilt flex flex-col justify-between rounded-2xl border border-blue-200/80 bg-blue-50/45 p-5 dark:border-blue-500/20 dark:bg-obsidian-950/80"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <Badge tone="blue">{entry.layer}</Badge>
                        <Icon
                          className="h-4 w-4 text-blue-700 dark:text-sky-400"
                          aria-hidden="true"
                        />
                      </div>
                      <h3 className="mt-3 text-base font-semibold text-slate-950 dark:text-white">
                        {entry.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {entry.summary}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bottom CTA */}
          <section className="relative overflow-hidden rounded-3xl border border-blue-500/35 bg-gradient-to-r from-slate-950 via-blue-950 to-slate-950 p-8 text-white shadow-blue-glow sm:p-10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl"
            />
            <div className="relative flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-xl space-y-2">
                <p className="font-mono-hash text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">
                  Ready on Base Sepolia
                </p>
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Ship verifiable code. Settle USDC without trust assumptions.
                </h2>
                <p className="text-sm text-blue-100/80">
                  Fund a milestone in under 60 seconds, attach encrypted acceptance suites, and let
                  deterministic verification settle every commit.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link href="/escrows/new">
                  <Button
                    variant="primary"
                    className="bg-blue-500 px-5 py-2.5 text-white hover:bg-blue-400 dark:bg-blue-500 dark:hover:bg-blue-400"
                  >
                    Create Escrow Now <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link href="/dashboard">
                  <Button
                    variant="secondary"
                    className="border-blue-400/40 bg-white/10 text-white hover:bg-white/20 dark:border-blue-400/40 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                  >
                    View Active Escrows
                  </Button>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}

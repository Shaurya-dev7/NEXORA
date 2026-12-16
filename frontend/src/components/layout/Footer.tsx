import { ExternalLink, Lock, ShieldCheck, Terminal } from "lucide-react";
import Link from "next/link";
import {
  ESCROW_CONTRACT_ADDRESS,
  isEscrowContractConfigured,
  NEXT_PUBLIC_CHAIN_ID
} from "@/lib/contracts";
import { baseScanAddressUrl, truncateHex } from "@/lib/format";
import { BrandMark } from "./BrandMark";

export function Footer() {
  const explorerUrl = isEscrowContractConfigured()
    ? baseScanAddressUrl(ESCROW_CONTRACT_ADDRESS, NEXT_PUBLIC_CHAIN_ID)
    : "https://sepolia.basescan.org";

  return (
    <footer className="relative mt-16 border-t border-blue-200/80 bg-white/75 backdrop-blur-xl dark:border-blue-500/20 dark:bg-obsidian-950/90">
      <div
        aria-hidden="true"
        className="h-[1px] w-full bg-gradient-to-r from-transparent via-blue-500/50 to-transparent"
      />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-4 md:col-span-2">
            <BrandMark href="/" />
            <p className="max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Deterministic smart-contract milestone escrow paired with an isolated Technical
              Referee. Zero probabilistic payout decisions — every USDC settlement is anchored by
              SHA-256 test hashes and EIP-712 cryptographic receipts on Base L2.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300/80 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800 dark:border-blue-500/35 dark:bg-blue-950/70 dark:text-sky-300">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-sky-400" />
                Base Sepolia ({NEXT_PUBLIC_CHAIN_ID})
              </span>
              <a
                href={explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono-hash inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100/90 px-3 py-1 text-xs font-medium text-slate-800 transition-colors hover:border-blue-500 hover:text-blue-700 dark:border-blue-500/25 dark:bg-obsidian-800 dark:text-slate-300 dark:hover:border-blue-400 dark:hover:text-sky-300"
              >
                <span>
                  Contract:{" "}
                  {isEscrowContractConfigured() ? truncateHex(ESCROW_CONTRACT_ADDRESS) : "Sepolia"}
                </span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-900 dark:text-blue-300">
              Workspace
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/dashboard"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-sky-300"
                >
                  Escrow Dashboard
                </Link>
              </li>
              <li>
                <Link
                  href="/escrows/new"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-sky-300"
                >
                  New Milestone Escrow
                </Link>
              </li>
              <li>
                <Link
                  href="/#receiptLookup"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-sky-300"
                >
                  Verify Public Receipt
                </Link>
              </li>
              <li>
                <Link
                  href="/arbiter"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-sky-300"
                >
                  Arbiter Multisig Queue
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-900 dark:text-blue-300">
              Security Guarantees
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              <li className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                <span>AES-256-GCM Hidden Test Vault</span>
              </li>
              <li className="flex items-center gap-2">
                <Terminal
                  className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400"
                  aria-hidden="true"
                />
                <span>
                  Offline Sandbox (
                  <code className="font-mono-hash text-[11px] text-blue-700 dark:text-sky-300">
                    --network=none
                  </code>
                  )
                </span>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck
                  className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400"
                  aria-hidden="true"
                />
                <span>Non-Custodial EIP-712 Settlement</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-blue-200/70 pt-6 text-xs text-slate-600 dark:border-blue-500/15 dark:text-slate-400">
          <p>
            &copy; {new Date().getFullYear()} NEXORA Protocol. Built for deterministic Web3 software
            settlement on Base L2.
          </p>
          <p className="font-mono-hash text-[11px] text-blue-700 dark:text-sky-400">
            10,000 BPS PRECISION &middot; 1.5% PROTOCOL FEE &middot; ZERO ADMIN WITHDRAWAL
          </p>
        </div>
      </div>
    </footer>
  );
}

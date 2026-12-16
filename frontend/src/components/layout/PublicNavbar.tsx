"use client";

import { ArrowUpRight, ExternalLink, Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  ESCROW_CONTRACT_ADDRESS,
  isEscrowContractConfigured,
  NEXT_PUBLIC_CHAIN_ID
} from "@/lib/contracts";
import { baseScanAddressUrl } from "@/lib/format";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const explorerUrl = isEscrowContractConfigured()
    ? baseScanAddressUrl(ESCROW_CONTRACT_ADDRESS, NEXT_PUBLIC_CHAIN_ID)
    : "https://sepolia.basescan.org";

  return (
    <header className="sticky top-0 z-30 border-b border-blue-200/70 bg-white/80 backdrop-blur-xl transition-colors dark:border-blue-500/20 dark:bg-obsidian-950/80">
      <div
        aria-hidden="true"
        className="h-[1px] w-full bg-gradient-to-r from-transparent via-blue-500/60 to-transparent"
      />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-7">
          <BrandMark href="/" />

          <nav aria-label="Main navigation" className="hidden items-center gap-1 sm:flex">
            <Link
              href="/dashboard"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 transition-all hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
            >
              Dashboard
            </Link>
            <Link
              href="/escrows/new"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 transition-all hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
            >
              Create Escrow
            </Link>
            <Link
              href="/#ladder"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 transition-all hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
            >
              Dispute Ladder
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <a
            href={explorerUrl}
            target="_blank"
            rel="noreferrer"
            title={
              isEscrowContractConfigured()
                ? `View NexoraEscrow (${ESCROW_CONTRACT_ADDRESS}) on BaseScan`
                : "Base Sepolia Explorer"
            }
            className="hidden items-center gap-1.5 rounded-full border border-blue-300/80 bg-blue-50/90 px-3 py-1 text-xs font-medium text-blue-800 transition-all hover:border-blue-500 hover:bg-blue-100 md:inline-flex dark:border-blue-500/35 dark:bg-blue-950/60 dark:text-sky-300 dark:hover:border-blue-400 dark:hover:bg-blue-900/50"
          >
            <span className="h-1.5 w-1.5 animate-pulse-node rounded-full bg-blue-600 dark:bg-sky-400" />
            <span>Base Sepolia (84532)</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>

          <ThemeToggle />

          <Link href="/dashboard" className="hidden sm:inline-flex">
            <Button variant="primary">
              Launch App <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-500/25 bg-white/80 text-slate-800 sm:hidden dark:bg-obsidian-800 dark:text-slate-100"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-blue-200/70 bg-white/95 px-4 py-3 backdrop-blur-xl sm:hidden dark:border-blue-500/20 dark:bg-obsidian-900/95">
          <div className="flex flex-col gap-2">
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-blue-500/15"
            >
              Dashboard
            </Link>
            <Link
              href="/escrows/new"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-blue-500/15"
            >
              Create Escrow
            </Link>
            <Link
              href="/#ladder"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-blue-500/15"
            >
              Dispute Ladder
            </Link>
            <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="pt-1">
              <Button variant="primary" className="w-full">
                Launch App
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

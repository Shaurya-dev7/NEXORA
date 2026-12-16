"use client";

import { Check, Copy, ExternalLink, Menu, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { baseSepolia } from "viem/chains";
import { useAccount, useSwitchChain } from "wagmi";
import { Button } from "@/components/ui/Button";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useAuthSync } from "@/hooks/useAuthSync";
import { ESCROW_CONTRACT_ADDRESS, isEscrowContractConfigured } from "@/lib/contracts";
import { baseScanAddressUrl, truncateHex } from "@/lib/format";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";

const NAV_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/escrows/new", label: "Create Escrow" }
];

export function Navbar() {
  const pathname = usePathname();
  const { ready, authenticated, login, logout, user } = useAppAuth();
  const { address, chainId, isConnected } = useAccount();
  const { switchChain, isPending: isSwitchingChain } = useSwitchChain();
  const { syncedUser } = useAuthSync();

  const [copied, setCopied] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const activeWallet = address ?? user?.wallet?.address ?? null;
  const wrongNetwork = Boolean(isConnected && chainId) && chainId !== baseSepolia.id;
  const navLinks =
    syncedUser?.role === "ARBITER"
      ? [...NAV_LINKS, { href: "/arbiter", label: "Arbiter" }]
      : NAV_LINKS;

  const contractExplorerUrl = isEscrowContractConfigured()
    ? baseScanAddressUrl(ESCROW_CONTRACT_ADDRESS, baseSepolia.id)
    : "https://sepolia.basescan.org";

  const handleCopyWallet = async () => {
    if (!activeWallet) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeWallet);
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-blue-200/70 bg-white/80 backdrop-blur-xl transition-colors dark:border-blue-500/20 dark:bg-obsidian-950/85">
      <div
        aria-hidden="true"
        className="h-[1px] w-full bg-gradient-to-r from-transparent via-blue-500/60 to-transparent"
      />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <BrandMark href="/" />

          <nav aria-label="Main navigation" className="hidden items-center gap-1 sm:flex">
            {navLinks.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                    active
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-600/25 dark:bg-blue-500/20 dark:text-sky-300 dark:ring-1 dark:ring-blue-500/40"
                      : "text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          {wrongNetwork ? (
            <button
              type="button"
              disabled={isSwitchingChain}
              onClick={() => switchChain({ chainId: baseSepolia.id })}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
              aria-label="Switch network to Base Sepolia"
            >
              <RefreshCw
                className={`h-3 w-3 ${isSwitchingChain ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>
                {isSwitchingChain ? "Switching..." : `Wrong Network (${chainId}) · Switch`}
              </span>
            </button>
          ) : (
            <a
              href={contractExplorerUrl}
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
          )}

          <ThemeToggle />

          {!ready ? (
            <span className="text-xs text-slate-600 dark:text-slate-400">Connecting...</span>
          ) : authenticated ? (
            <div className="flex items-center gap-2">
              {activeWallet && (
                <div className="inline-flex items-center overflow-hidden rounded-lg border border-blue-300/80 bg-blue-50/70 text-xs text-slate-800 dark:border-blue-500/30 dark:bg-obsidian-800/90 dark:text-slate-200">
                  <button
                    type="button"
                    onClick={() => void handleCopyWallet()}
                    title={`Copy full address: ${activeWallet}`}
                    aria-label={
                      copied ? "Wallet address copied" : `Copy wallet address ${activeWallet}`
                    }
                    className="font-mono-hash inline-flex items-center gap-1.5 px-2.5 py-1.5 transition-colors hover:bg-blue-100/80 hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-blue-500/15 dark:hover:text-white"
                  >
                    <span>{copied ? "Copied!" : truncateHex(activeWallet)}</span>
                    {copied ? (
                      <Check
                        className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy
                        className="h-3.5 w-3.5 text-blue-700 dark:text-sky-400"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  <a
                    href={baseScanAddressUrl(activeWallet, baseSepolia.id)}
                    target="_blank"
                    rel="noreferrer"
                    title="View wallet on BaseScan"
                    aria-label={`View ${activeWallet} on BaseScan`}
                    className="inline-flex items-center border-l border-blue-200 px-2 py-1.5 text-blue-700 transition-colors hover:bg-blue-100/80 hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-blue-500/25 dark:text-sky-400 dark:hover:bg-blue-500/15 dark:hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}
              <Button variant="secondary" onClick={() => void logout()}>
                Sign out
              </Button>
            </div>
          ) : (
            <Button variant="primary" onClick={login}>
              Sign in with GitHub / Wallet
            </Button>
          )}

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
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
            {navLinks.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-blue-600 text-white dark:bg-blue-500/20 dark:text-sky-300"
                      : "text-slate-800 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-blue-500/15"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}

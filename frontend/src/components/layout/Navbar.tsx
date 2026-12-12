"use client";

import { Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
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
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const activeWallet = address ?? user?.wallet?.address ?? null;
  const wrongNetwork =
    Boolean(isConnected && chainId) && chainId !== baseSepolia.id;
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
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
              NX
            </span>
            <span>NEXORA</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 sm:flex">
            {navLinks.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {wrongNetwork ? (
            <button
              type="button"
              disabled={isSwitchingChain}
              onClick={() => switchChain({ chainId: baseSepolia.id })}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              aria-label="Switch network to Base Sepolia"
            >
              <RefreshCw
                className={`h-3 w-3 ${isSwitchingChain ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>
                {isSwitchingChain
                  ? "Switching..."
                  : `Wrong Network (${chainId}) · Switch`}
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
              className="hidden items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 md:inline-flex"
            >
              <span>Base Sepolia (84532)</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}

          {!ready ? (
            <span className="text-xs text-slate-500">Connecting...</span>
          ) : authenticated ? (
            <div className="flex items-center gap-2">
              {activeWallet && (
                <div className="inline-flex items-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-700">
                  <button
                    type="button"
                    onClick={() => void handleCopyWallet()}
                    title={`Copy full address: ${activeWallet}`}
                    aria-label={copied ? "Wallet address copied" : `Copy wallet address ${activeWallet}`}
                    className="font-mono-hash inline-flex items-center gap-1.5 px-2.5 py-1 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  >
                    <span>{copied ? "Copied!" : truncateHex(activeWallet)}</span>
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    )}
                  </button>
                  <a
                    href={baseScanAddressUrl(activeWallet, baseSepolia.id)}
                    target="_blank"
                    rel="noreferrer"
                    title="View wallet on BaseScan"
                    aria-label={`View ${activeWallet} on BaseScan`}
                    className="inline-flex items-center border-l border-slate-200 px-2 py-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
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
        </div>
      </div>
    </header>
  );
}

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import {
  ESCROW_CONTRACT_ADDRESS,
  isEscrowContractConfigured,
  NEXT_PUBLIC_CHAIN_ID
} from "@/lib/contracts";
import { baseScanAddressUrl } from "@/lib/format";

export function PublicNavbar() {
  const explorerUrl = isEscrowContractConfigured()
    ? baseScanAddressUrl(ESCROW_CONTRACT_ADDRESS, NEXT_PUBLIC_CHAIN_ID)
    : "https://sepolia.basescan.org";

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
            <Link
              href="/dashboard"
              className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              Dashboard
            </Link>
            <Link
              href="/escrows/new"
              className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              Create Escrow
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <a
            href={explorerUrl}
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
          <Link href="/dashboard">
            <Button variant="primary">Launch App</Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

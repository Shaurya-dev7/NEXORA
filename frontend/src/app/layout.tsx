import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "NEXORA — Smart-Contract Milestone Escrow & Automated Technical Referee",
  description:
    "Trustless USDC milestone escrow on Base L2 with deterministic GitHub Actions test verification and EIP-712 Verification Receipts."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VerificationReceiptView } from "@/components/receipt/VerificationReceiptView";
import type { PublicReceiptDto } from "@/lib/api";

const SAMPLE_RECEIPT: PublicReceiptDto = {
  runId: "55555555-5555-4555-8555-555555555555",
  commitSha: "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
  prNumber: 12,
  status: "PASSED",
  scoreBps: 8_000,
  sanitizedLog: "Deterministic score: 8000/10000 bps",
  receiptNonce: "42",
  refereeSignature: "0xdeadbeef",
  txHash: `0x${"ab".repeat(32)}`,
  createdAt: "2026-12-10T10:00:00Z",
  payoutPreview: {
    grossDevShare: "800000000",
    platformFee: "12000000",
    netDevPayout: "788000000",
    clientRefund: "200000000"
  },
  milestone: {
    id: "44444444-4444-4444-8444-444444444444",
    onchainMilestoneId: "1",
    title: "Build Auth API",
    amountUsdcUnits: "1000000000",
    minFloorBps: 7_000,
    challengeWindowSec: 172_800,
    deadlineAt: "2027-01-01T00:00:00Z",
    specHash: `0x${"11".repeat(32)}`,
    publicTestsHash: `0x${"22".repeat(32)}`,
    hiddenTestsHash: `0x${"33".repeat(32)}`,
    status: "VERIFYING"
  },
  escrow: {
    id: "33333333-3333-4333-8333-333333333333",
    repoFullName: "Shaurya-dev7/NEXORA",
    chainId: 84532,
    clientWallet: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    developerWallet: "0xcccccccccccccccccccccccccccccccccccccccc"
  }
};

describe("VerificationReceiptView", () => {
  it("renders score, USDC payout breakdown, hashes, signature, and sanitized log", () => {
    render(<VerificationReceiptView receipt={SAMPLE_RECEIPT} />);

    expect(screen.getByText("Build Auth API")).toBeInTheDocument();
    expect(screen.getByText("Shaurya-dev7/NEXORA")).toBeInTheDocument();
    expect(screen.getByText("1,000.00 USDC")).toBeInTheDocument();
    expect(screen.getByText("788.00 USDC")).toBeInTheDocument();
    expect(screen.getByText("12.00 USDC")).toBeInTheDocument();
    expect(screen.getByText("200.00 USDC")).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_RECEIPT.commitSha)).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_RECEIPT.milestone.specHash)).toBeInTheDocument();
    expect(screen.getByText("0xdeadbeef")).toBeInTheDocument();
    expect(screen.getByText("Deterministic score: 8000/10000 bps")).toBeInTheDocument();
  });
});

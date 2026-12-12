import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArbiterPanel } from "@/components/arbiter/ArbiterPanel";
import type { ArbiterQueueItemDto } from "@/lib/api";

const DISPUTE_ITEM: ArbiterQueueItemDto = {
  milestoneId: "55555555-5555-4555-8555-555555555555",
  onchainMilestoneId: "3",
  title: "Webhook Signature Verification",
  status: "ARBITRATION_ACTIVE",
  amountUsdcUnits: "1000000000",
  minFloorBps: 7000,
  specHash: `0x${"11".repeat(32)}`,
  publicTestsHash: `0x${"22".repeat(32)}`,
  hiddenTestsHash: `0x${"33".repeat(32)}`,
  verifiedScoreBps: 6500,
  verifiedCommitSha: "a".repeat(40),
  diffUrl: "https://github.com/Shaurya-dev7/NEXORA/pull/9/files",
  escrow: {
    id: "44444444-4444-4444-8444-444444444444",
    repoFullName: "Shaurya-dev7/NEXORA",
    chainId: 84532,
    clientWallet: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    developerWallet: "0xdddddddddddddddddddddddddddddddddddddddd"
  },
  testVault: {
    runnerType: "PYTEST",
    weightsJson: { public: 3000, hidden: 7000 },
    purgedAt: null
  },
  refereeRuns: [
    {
      id: "77777777-7777-4777-8777-777777777777",
      commitSha: "a".repeat(40),
      prNumber: 9,
      status: "FAILED",
      scoreBps: 6500,
      sanitizedLog: "1/2 hidden passed",
      createdAt: "2026-12-09T00:00:00Z"
    }
  ],
  disputes: [
    {
      id: "88888888-8888-4888-8888-888888888888",
      layer: "ARBITRATION_ACTIVE",
      proposedDevBps: null,
      proposedBy: null,
      clientStaked: true,
      devStaked: true,
      rulingEvidenceHash: `0x${"ee".repeat(32)}`,
      resolvedAt: null
    }
  ]
};

describe("ArbiterPanel (Layer 4)", () => {
  const arb1 = "0x1111111111111111111111111111111111111111";
  const arb2 = "0x2222222222222222222222222222222222222222";
  const arb3 = "0x3333333333333333333333333333333333333333";

  it("restricts non-arbiter users cleanly", () => {
    render(
      <ArbiterPanel
        disputes={[]}
        arbiters={[arb1, arb2, arb3]}
        activeWallet={arb1}
        isArbiterRole={false}
        onInspectVault={vi.fn()}
        onPinRulingEvidence={vi.fn()}
        onSubmitRuling={vi.fn()}
      />
    );

    expect(screen.getByText(/Restricted Technical Arbiter Panel/i)).toBeInTheDocument();
  });

  it("allows ARBITER to inspect hidden tests in ARBITRATION_ACTIVE and submit ruling with PRD 12.4 modal", async () => {
    const onInspectVault = vi.fn(async () => ({
      milestoneId: DISPUTE_ITEM.milestoneId,
      runnerType: "PYTEST" as const,
      weightsBps: { public: 3000, hidden: 7000 },
      hiddenTestsHash: DISPUTE_ITEM.hiddenTestsHash,
      hiddenTestsBase64: "ZGVmIHRlc3QoKTo=",
      hiddenTestsUtf8Preview: "def test_secret(): assert True"
    }));
    const onSubmitRuling = vi.fn(async () => {});

    render(
      <ArbiterPanel
        disputes={[DISPUTE_ITEM]}
        arbiters={[arb1, arb2, arb3]}
        activeWallet={arb1}
        isArbiterRole={true}
        onInspectVault={onInspectVault}
        onPinRulingEvidence={vi.fn(async () => `0x${"ff".repeat(32)}`)}
        onSubmitRuling={onSubmitRuling}
      />
    );

    expect(screen.getByRole("link", { name: /Inspect Git Diff/i })).toHaveAttribute(
      "href",
      DISPUTE_ITEM.diffUrl
    );

    fireEvent.click(screen.getByRole("button", { name: /Decrypt & Inspect Hidden Tests/i }));
    expect(await screen.findByText("def test_secret(): assert True")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Developer Award/i), { target: { value: "7000" } });
    fireEvent.click(screen.getByRole("button", { name: /Submit Arbiter Vote/i }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("PRD §12.4 Deposit Outcome Rule");
    expect(dialog).toHaveTextContent("Developer prevails (>50%)");

    fireEvent.click(screen.getByRole("button", { name: /Cast Binding Vote/i }));
    await waitFor(() =>
      expect(onSubmitRuling).toHaveBeenCalledWith({
        milestoneId: DISPUTE_ITEM.milestoneId,
        onchainMilestoneId: "3",
        devBps: 7000,
        clientBps: 3000,
        rulingEvidenceHash: `0x${"ee".repeat(32)}`
      })
    );
  });
});

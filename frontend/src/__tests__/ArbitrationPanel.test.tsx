import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArbitrationPanel } from "@/components/escrow/ArbitrationPanel";

describe("ArbitrationPanel (Layer 3)", () => {
  const clientWallet = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const devWallet = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

  it("displays clamped 5% deposit (25-250 USDC) and PRD 12.4 outcome rule in ConfirmModal", () => {
    const onEscalate = vi.fn(async () => {});
    render(
      <ArbitrationPanel
        milestoneStatus="DISPUTED_NEGOTIATION"
        amountUsdcUnits={2_000_000_000n} // 2,000 USDC -> 5% = 100 USDC
        activeWallet={clientWallet}
        isParticipant={true}
        arbitrationState={null}
        onEscalate={onEscalate}
        onMatchDeposit={vi.fn(async () => {})}
        onClaimDefaultWin={vi.fn(async () => {})}
      />
    );

    expect(screen.getAllByText("100.00 USDC").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: /Approve & Escalate/i }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("PRD §12.4 Deposit Outcome Rule");
    expect(dialog).toHaveTextContent("5000 / 5000 exact tie");

    fireEvent.click(screen.getByRole("button", { name: /Approve USDC & Stake/i }));
    expect(onEscalate).toHaveBeenCalledWith(100_000_000n);
  });

  it("enables Claim 100% Default Win once 48h matching window expires", () => {
    const onClaimDefaultWin = vi.fn(async () => {});
    const pastDeadlineSec = Math.floor(Date.now() / 1000) - 60;

    render(
      <ArbitrationPanel
        milestoneStatus="ARBITRATION_DEPOSIT"
        amountUsdcUnits={100_000_000n} // 100 USDC -> clamped to 25 USDC
        activeWallet={devWallet}
        isParticipant={true}
        arbitrationState={{
          requiredDeposit: 25_000_000n,
          depositDeadline: pastDeadlineSec,
          firstDepositor: clientWallet,
          clientDeposited: true,
          devDeposited: false
        }}
        nowMs={Date.now()}
        onEscalate={vi.fn(async () => {})}
        onMatchDeposit={vi.fn(async () => {})}
        onClaimDefaultWin={onClaimDefaultWin}
      />
    );

    expect(screen.getByText("25.00 USDC")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Claim 100% Default Win/i }));
    expect(onClaimDefaultWin).toHaveBeenCalledTimes(1);
  });
});

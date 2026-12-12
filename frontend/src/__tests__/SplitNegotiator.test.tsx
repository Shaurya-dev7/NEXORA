import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SplitNegotiator } from "@/components/escrow/SplitNegotiator";

describe("SplitNegotiator (Layer 2)", () => {
  const clientWallet = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const devWallet = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

  it("renders in FUNDED, VERIFYING, and DISPUTED_NEGOTIATION and submits 10000-bps split", async () => {
    const onProposeSplit = vi.fn(async () => {});
    const { rerender } = render(
      <SplitNegotiator
        milestoneStatus="FUNDED"
        amountUsdcUnits={1_000_000_000n}
        activeWallet={clientWallet}
        isParticipant={true}
        activeProposal={null}
        onProposeSplit={onProposeSplit}
        onAcceptSplit={vi.fn(async () => {})}
      />
    );

    expect(screen.getByText(/Layer 2: Mutual Split Negotiation/i)).toBeInTheDocument();

    const input = screen.getByLabelText(/Exact Basis Points/i);
    fireEvent.change(input, { target: { value: "8000" } });
    fireEvent.click(screen.getByRole("button", { name: /Propose Split On-Chain/i }));

    expect(onProposeSplit).toHaveBeenCalledWith(8000, 2000);

    rerender(
      <SplitNegotiator
        milestoneStatus="VERIFYING"
        amountUsdcUnits={1_000_000_000n}
        activeWallet={clientWallet}
        isParticipant={true}
        activeProposal={null}
        onProposeSplit={onProposeSplit}
        onAcceptSplit={vi.fn(async () => {})}
      />
    );
    expect(screen.getByText(/Available in VERIFYING/i)).toBeInTheDocument();
  });

  it("disables Accept for own proposal and enables atomic Accept modal for counterparty", () => {
    const onAcceptSplit = vi.fn(async () => {});
    const activeProposal = {
      proposer: clientWallet,
      devBps: 7500,
      clientBps: 2500,
      active: true
    };

    const { rerender } = render(
      <SplitNegotiator
        milestoneStatus="DISPUTED_NEGOTIATION"
        amountUsdcUnits={1_000_000_000n}
        activeWallet={clientWallet}
        isParticipant={true}
        activeProposal={activeProposal}
        onProposeSplit={vi.fn(async () => {})}
        onAcceptSplit={onAcceptSplit}
      />
    );

    expect(screen.getByRole("button", { name: /Awaiting Counterparty/i })).toBeDisabled();

    rerender(
      <SplitNegotiator
        milestoneStatus="DISPUTED_NEGOTIATION"
        amountUsdcUnits={1_000_000_000n}
        activeWallet={devWallet}
        isParticipant={true}
        activeProposal={activeProposal}
        onProposeSplit={vi.fn(async () => {})}
        onAcceptSplit={onAcceptSplit}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Accept Split & Settle/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Accept & Settle Atomically/i }));
    expect(onAcceptSplit).toHaveBeenCalledTimes(1);
  });
});

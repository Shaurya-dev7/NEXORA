import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FundingStepper } from "@/components/escrow/FundingStepper";

describe("FundingStepper", () => {
  const baseProps = {
    milestoneTitle: "Auth Service MVP",
    amountUsdcUnits: 1_000_000_000n,
    developerWallet: "0xcccccccccccccccccccccccccccccccccccccccc",
    step: "idle" as const,
    approveTxHash: null,
    fundTxHash: null,
    errorMessage: null,
    needsApproval: true,
    onStartFunding: vi.fn(async () => {})
  };

  it("displays financial breakdown and opens accessible confirmation modal", () => {
    const onStartFunding = vi.fn(async () => {});
    render(<FundingStepper {...baseProps} onStartFunding={onStartFunding} />);

    expect(screen.getByText("1,000.00 USDC")).toBeInTheDocument();
    expect(screen.getByText("15.00 USDC")).toBeInTheDocument();
    expect(screen.getByText("985.00 USDC")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Approve & Lock USDC/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Confirm & Sign/i }));
    expect(onStartFunding).toHaveBeenCalledTimes(1);
  });

  it("renders error alert and success links properly", () => {
    const { rerender } = render(
      <FundingStepper
        {...baseProps}
        step="error"
        errorMessage="Please approve USDC spending before funding the escrow."
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Please approve USDC spending");

    rerender(
      <FundingStepper
        {...baseProps}
        step="success"
        approveTxHash={"0x" + "aa".repeat(32) as `0x${string}`}
        fundTxHash={"0x" + "bb".repeat(32) as `0x${string}`}
      />
    );
    expect(screen.getByRole("status")).toHaveTextContent("Escrow funded and active");
    expect(screen.getByText(/View Approval Tx/i)).toBeInTheDocument();
    expect(screen.getByText(/View Lock Tx/i)).toBeInTheDocument();
  });
});

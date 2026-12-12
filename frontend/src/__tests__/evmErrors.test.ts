import { encodeErrorResult } from "viem";
import { describe, expect, it } from "vitest";
import { translateEvmError } from "@/lib/evmErrors";
import { nexoraEscrowAbi } from "@/lib/nexoraEscrowAbi";

describe("translateEvmError", () => {
  it("translates NexoraEscrow custom error names into plain English", () => {
    expect(translateEvmError(new Error("Execution reverted: ScoreBelowFloor(6500, 7000)"))).toContain(
      "minimum passing floor"
    );
    expect(translateEvmError(new Error("ChallengeWindowActive()"))).toContain(
      "48-hour challenge window is still active"
    );
    expect(translateEvmError(new Error("InvalidSignature()"))).toContain(
      "cryptographic signature is invalid"
    );
    expect(translateEvmError(new Error("NonceAlreadyUsed()"))).toContain(
      "nonce has already been submitted"
    );
  });

  it("decodes raw hex custom error data via compiled NexoraEscrow ABI", () => {
    const encoded = encodeErrorResult({
      abi: nexoraEscrowAbi,
      errorName: "DeadlineNotReached"
    });
    expect(translateEvmError(new Error(`Contract reverted with data: ${encoded}`))).toContain(
      "after the milestone deadline passes"
    );
  });

  it("translates ERC-20 allowance/balance and wallet rejection errors", () => {
    expect(translateEvmError(new Error("ERC20InsufficientAllowance"))).toContain(
      "approve USDC spending"
    );
    expect(translateEvmError(new Error("transfer amount exceeds balance"))).toContain(
      "Insufficient USDC balance"
    );
    expect(translateEvmError(new Error("User rejected the request"))).toContain(
      "Transaction cancelled"
    );
  });
});

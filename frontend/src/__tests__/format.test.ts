import { describe, expect, it } from "vitest";
import { formatBpsPercent, formatUsdc, parseUsdcToUnits, previewPayout } from "@/lib/format";

describe("format & BigInt payout helpers", () => {
  it("formats and parses 6-decimal USDC units without float precision loss", () => {
    expect(formatUsdc(1_000_000_000n)).toBe("1,000.00 USDC");
    expect(formatUsdc("50000000")).toBe("50.00 USDC");
    expect(parseUsdcToUnits("1250.75")).toBe(1_250_750_000n);
    expect(parseUsdcToUnits("abc")).toBeNull();
  });

  it("computes payout breakdown matching NexoraEscrow.sol", () => {
    const res = previewPayout(1_000_000_000n, 8_000n);
    expect(res.grossDevShare).toBe(800_000_000n);
    expect(res.platformFee).toBe(12_000_000n);
    expect(res.netDevPayout).toBe(788_000_000n);
    expect(res.clientRefund).toBe(200_000_000n);
    expect(formatBpsPercent(7500)).toBe("75%");
    expect(formatBpsPercent(7525)).toBe("75.25%");
  });
});

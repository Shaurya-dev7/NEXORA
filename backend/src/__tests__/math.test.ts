import { describe, expect, it } from "vitest";
import {
  assertValidWeightsBps,
  calculateArbitrationDeposit,
  calculatePayout
} from "../utils/math.js";

describe("BigInt payout & arbitration math", () => {
  it("matches NexoraEscrow.sol payout math and conserves exact USDC units", () => {
    // 1,000 USDC at 80% score -> 800 gross dev, 12 fee, 788 net dev, 200 client refund
    const res = calculatePayout(1_000_000_000n, 8_000n);
    expect(res.grossDevShare).toBe(800_000_000n);
    expect(res.platformFee).toBe(12_000_000n);
    expect(res.netDevPayout).toBe(788_000_000n);
    expect(res.clientRefund).toBe(200_000_000n);
    expect(res.netDevPayout + res.platformFee + res.clientRefund).toBe(1_000_000_000n);
  });

  it("handles odd amounts without losing dust wei", () => {
    const amount = 123_456_789n;
    for (const bps of [0n, 3333n, 5000n, 7777n, 10000n]) {
      const r = calculatePayout(amount, bps);
      expect(r.netDevPayout + r.platformFee + r.clientRefund).toBe(amount);
    }
  });

  it("clamps arbitration deposit to [25 USDC, 250 USDC]", () => {
    expect(calculateArbitrationDeposit(100_000_000n)).toBe(25_000_000n);
    expect(calculateArbitrationDeposit(2_000_000_000n)).toBe(100_000_000n);
    expect(calculateArbitrationDeposit(50_000_000_000n)).toBe(250_000_000n);
  });

  it("validates integer basis-point weights summing to 10000", () => {
    expect(assertValidWeightsBps({ unit: 6000, integration: 4000 })).toBe(10_000);
    expect(() => assertValidWeightsBps({ unit: 5000, integration: 4000 })).toThrow();
    expect(() => assertValidWeightsBps({ unit: 50.5 as unknown as number, a: 9949.5 })).toThrow();
    expect(() => assertValidWeightsBps({})).toThrow();
  });
});

import { describe, expect, it } from "vitest";
import {
  computeWeightedScoreBps,
  formatSanitizedSummary,
  sanitizeRunnerLog,
  signCallbackPayload
} from "./calculate-score.js";

describe("referee-runner calculate-score", () => {
  it("computes exact integer weighted basis points", () => {
    const out = computeWeightedScoreBps(
      { public: 3000, hidden: 7000 },
      {
        public: { passed: 10, total: 10 },
        hidden: { passed: 7, total: 10 }
      }
    );

    // 3000 * 10/10 + 7000 * 7/10 = 3000 + 4900 = 7900 bps
    expect(out.scoreBps).toBe(7900);
    expect(out.passedCount).toBe(17);
    expect(out.totalCount).toBe(20);
  });

  it("handles fractional floor division deterministically without floating-point drift", () => {
    const out = computeWeightedScoreBps(
      { unit: 5000, edge: 5000 },
      {
        unit: { passed: 2, total: 3 },
        edge: { passed: 1, total: 3 }
      }
    );

    // floor(5000*2/3) = 3333; floor(5000*1/3) = 1666 -> 4999 bps
    expect(out.scoreBps).toBe(4999);
  });

  it("forces scoreBps to 0 on sandbox timeout", () => {
    const out = computeWeightedScoreBps(
      { public: 5000, hidden: 5000 },
      {
        public: { passed: 5, total: 5 },
        hidden: { passed: 5, total: 5 }
      },
      true
    );

    expect(out.scoreBps).toBe(0);
    expect(out.passedCount).toBe(0);
  });

  it("strips hidden test assertions, file paths, and secrets from logs", () => {
    const dirtyLog = [
      "PASS test_public_health",
      "FAIL /nexora-hidden/test_secret_check.py",
      "AssertionError: expected secret token 42",
      "assert response.status_code == 200",
      "VAULT_MASTER_KEY=abcdef123456",
      "Bearer eyJhbGciOiJIUzI1NiJ9.secret.sig",
      "key=0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    ].join("\n");

    const cleaned = sanitizeRunnerLog(dirtyLog);
    expect(cleaned).toContain("PASS test_public_health");
    expect(cleaned).not.toContain("/nexora-hidden/test_secret_check.py");
    expect(cleaned).not.toContain("AssertionError");
    expect(cleaned).not.toContain("assert response.status_code");
    expect(cleaned).not.toContain("abcdef123456");
    expect(cleaned).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(cleaned).not.toContain("0123456789abcdef0123456789abcdef");

    const formatted = formatSanitizedSummary(
      computeWeightedScoreBps({ public: 10_000 }, { public: { passed: 1, total: 1 } }),
      dirtyLog,
      false
    );
    expect(formatted).not.toContain("AssertionError");
  });

  it("generates deterministic HMAC-SHA256 callback signatures", () => {
    const sig1 = signCallbackPayload("1700000000", '{"scoreBps":9000}', "secret-key");
    const sig2 = signCallbackPayload("1700000000", '{"scoreBps":9000}', "secret-key");
    const sig3 = signCallbackPayload("1700000001", '{"scoreBps":9000}', "secret-key");

    expect(sig1).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(sig1).toBe(sig2);
    expect(sig1).not.toBe(sig3);
  });
});

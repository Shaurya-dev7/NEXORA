import { describe, expect, it } from "vitest";
import { VaultService } from "../services/vault.service.js";

const MASTER_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("VaultService", () => {
  const vaultService = new VaultService(MASTER_KEY);

  it("hashes, encrypts, decrypts, and verifies SHA-256 parity", () => {
    const hiddenSource = Buffer.from("def test_secret(): assert True\n", "utf8");
    const prepared = vaultService.prepareMilestoneVault({
      specContent: "# API Contract\nMust return 200 OK.",
      publicTestsContent: "def test_public(): assert True",
      hiddenTestsArchiveBase64: hiddenSource.toString("base64"),
      runnerType: "PYTEST",
      weightsBps: { public: 3000, hidden: 7000 }
    });

    expect(prepared.specHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(prepared.publicTestsHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(prepared.hiddenTestsHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(prepared.encryptedHiddenBlob.equals(hiddenSource)).toBe(false);

    const decrypted = vaultService.decryptAndVerifyVault(
      {
        encryptedHiddenBlob: prepared.encryptedHiddenBlob,
        iv: prepared.iv,
        authTag: prepared.authTag,
        purgedAt: null
      },
      prepared.hiddenTestsHash
    );
    expect(decrypted.equals(hiddenSource)).toBe(true);
  });

  it("rejects mismatched on-chain hash, purged vaults, and invalid base64", () => {
    const hiddenSource = Buffer.from("test('ok', () => {})", "utf8");
    const prepared = vaultService.prepareMilestoneVault({
      specContent: "Spec v1",
      publicTestsContent: "Public v1",
      hiddenTestsArchiveBase64: hiddenSource.toString("base64"),
      runnerType: "JEST",
      weightsBps: { core: 10_000 }
    });

    expect(() =>
      vaultService.decryptAndVerifyVault(
        {
          encryptedHiddenBlob: prepared.encryptedHiddenBlob,
          iv: prepared.iv,
          authTag: prepared.authTag,
          purgedAt: null
        },
        "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"
      )
    ).toThrow(/does not match/);

    expect(() =>
      vaultService.decryptAndVerifyVault(
        {
          encryptedHiddenBlob: Buffer.alloc(0),
          iv: prepared.iv,
          authTag: prepared.authTag,
          purgedAt: new Date()
        },
        prepared.hiddenTestsHash
      )
    ).toThrow(/purged/);

    expect(() =>
      vaultService.prepareMilestoneVault({
        specContent: "Spec",
        publicTestsContent: "Pub",
        hiddenTestsArchiveBase64: "not-valid-base64!!!",
        runnerType: "PYTEST",
        weightsBps: { core: 10_000 }
      })
    ).toThrow(/valid Base64/);
  });
});

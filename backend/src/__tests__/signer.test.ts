import { verifyTypedData } from "viem";
import { describe, expect, it } from "vitest";
import { VERIFICATION_RECEIPT_TYPES } from "../abi/nexoraEscrowAbi.js";
import { SignerService } from "../services/signer.service.js";

const TEST_REFEREE_PK =
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" as const;
const CONTRACT_ADDR = "0x1111111111111111111111111111111111111111" as const;
const COMMIT_HASH =
  "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as const;

describe("SignerService EIP-712 parity", () => {
  it("signs VerificationReceipt matching NexoraEscrow.sol domain and types", async () => {
    const signer = new SignerService({
      refereePrivateKey: TEST_REFEREE_PK,
      chainId: 84532,
      verifyingContract: CONTRACT_ADDR
    });

    const signature = await signer.signVerificationReceipt({
      milestoneId: 1n,
      commitHash: COMMIT_HASH,
      scoreBps: 9_250n,
      nonce: 42n
    });

    const valid = await verifyTypedData({
      address: signer.getAddress(),
      domain: {
        name: "NexoraEscrow",
        version: "1",
        chainId: 84532,
        verifyingContract: CONTRACT_ADDR
      },
      types: VERIFICATION_RECEIPT_TYPES,
      primaryType: "VerificationReceipt",
      message: {
        milestoneId: 1n,
        commitHash: COMMIT_HASH,
        scoreBps: 9_250n,
        nonce: 42n
      },
      signature
    });

    expect(valid).toBe(true);

    // Wrong chainId fails verification (cross-chain replay protection)
    const wrongChainValid = await verifyTypedData({
      address: signer.getAddress(),
      domain: {
        name: "NexoraEscrow",
        version: "1",
        chainId: 8453,
        verifyingContract: CONTRACT_ADDR
      },
      types: VERIFICATION_RECEIPT_TYPES,
      primaryType: "VerificationReceipt",
      message: {
        milestoneId: 1n,
        commitHash: COMMIT_HASH,
        scoreBps: 9_250n,
        nonce: 42n
      },
      signature
    });

    expect(wrongChainValid).toBe(false);
  });

  it("rejects out-of-range scoreBps or malformed commitHash", async () => {
    const signer = new SignerService({
      refereePrivateKey: TEST_REFEREE_PK,
      chainId: 84532,
      verifyingContract: CONTRACT_ADDR
    });

    await expect(
      signer.signVerificationReceipt({
        milestoneId: 1n,
        commitHash: COMMIT_HASH,
        scoreBps: 10_001n,
        nonce: 1n
      })
    ).rejects.toThrow();

    await expect(
      signer.signVerificationReceipt({
        milestoneId: 1n,
        commitHash: "0x1234" as `0x${string}`,
        scoreBps: 8_000n,
        nonce: 1n
      })
    ).rejects.toThrow();
  });
});

import type { RunnerType, TestVault } from "@prisma/client";
import { ConflictError, ValidationError } from "../utils/errors.js";
import { decryptAes256Gcm, encryptAes256Gcm, sha256Bytes32 } from "../utils/crypto.js";
import { assertValidWeightsBps, MAX_HIDDEN_TESTS_BYTES } from "../utils/math.js";

export interface PrepareVaultInput {
  specContent: string;
  publicTestsContent: string;
  hiddenTestsArchiveBase64: string;
  runnerType: RunnerType;
  weightsBps: Record<string, number>;
}

export interface PreparedMilestoneVault {
  specHash: `0x${string}`;
  publicTestsHash: `0x${string}`;
  hiddenTestsHash: `0x${string}`;
  runnerType: RunnerType;
  weightsBps: Record<string, number>;
  encryptedHiddenBlob: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export class VaultService {
  constructor(private readonly masterKeyHex: string) {}

  /**
   * Validates test weights & archive size, computes content-addressed SHA-256 hashes,
   * and encrypts the hidden test archive via AES-256-GCM with a per-milestone IV.
   */
  prepareMilestoneVault(input: PrepareVaultInput): PreparedMilestoneVault {
    assertValidWeightsBps(input.weightsBps);

    const trimmedBase64 = input.hiddenTestsArchiveBase64.trim();
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(trimmedBase64) || trimmedBase64.length % 4 !== 0) {
      throw new ValidationError("hiddenTestsArchiveBase64 must be valid Base64");
    }

    const hiddenBuffer = Buffer.from(trimmedBase64, "base64");
    if (hiddenBuffer.length === 0) {
      throw new ValidationError("Hidden test archive cannot be empty");
    }
    if (hiddenBuffer.length > MAX_HIDDEN_TESTS_BYTES) {
      throw new ValidationError(
        `Hidden test archive exceeds maximum size of ${MAX_HIDDEN_TESTS_BYTES} bytes (10 MB)`
      );
    }

    const specHash = sha256Bytes32(input.specContent);
    const publicTestsHash = sha256Bytes32(input.publicTestsContent);
    const hiddenTestsHash = sha256Bytes32(hiddenBuffer);

    const { encryptedBlob, iv, authTag } = encryptAes256Gcm(hiddenBuffer, this.masterKeyHex);

    return {
      specHash,
      publicTestsHash,
      hiddenTestsHash,
      runnerType: input.runnerType,
      weightsBps: input.weightsBps,
      encryptedHiddenBlob: encryptedBlob,
      iv,
      authTag
    };
  }

  /**
   * Decrypts hidden tests for sandbox execution and verifies SHA-256 parity against the
   * pinned on-chain commitment before releasing to the isolated runner.
   */
  decryptAndVerifyVault(
    vault: Pick<TestVault, "encryptedHiddenBlob" | "iv" | "authTag" | "purgedAt">,
    expectedHiddenTestsHash: string
  ): Buffer {
    if (vault.purgedAt) {
      throw new ConflictError("Hidden test archive has already been purged");
    }

    const plaintext = decryptAes256Gcm(
      Buffer.from(vault.encryptedHiddenBlob),
      Buffer.from(vault.iv),
      Buffer.from(vault.authTag),
      this.masterKeyHex
    );

    const actualHash = sha256Bytes32(plaintext);
    if (actualHash.toLowerCase() !== expectedHiddenTestsHash.toLowerCase()) {
      throw new ConflictError("Decrypted hidden test hash does not match on-chain commitment");
    }

    return plaintext;
  }
}

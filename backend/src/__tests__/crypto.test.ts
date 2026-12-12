import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { decryptAes256Gcm, encryptAes256Gcm, sha256Bytes32 } from "../utils/crypto.js";
import { createLogger } from "../utils/logger.js";

const TEST_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OTHER_KEY = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";

describe("crypto utils", () => {
  it("encrypts and decrypts payloads with AES-256-GCM and unique IVs", () => {
    const plaintext = Buffer.from("def test_hidden_edge_case(): assert 1 + 1 == 2", "utf8");
    const first = encryptAes256Gcm(plaintext, TEST_KEY);
    const second = encryptAes256Gcm(plaintext, TEST_KEY);

    expect(first.iv.length).toBe(12);
    expect(first.authTag.length).toBe(16);
    expect(first.iv.equals(second.iv)).toBe(false);

    const decrypted = decryptAes256Gcm(first.encryptedBlob, first.iv, first.authTag, TEST_KEY);
    expect(decrypted.equals(plaintext)).toBe(true);
  });

  it("rejects tampered ciphertext, authTag, or wrong key", () => {
    const plaintext = Buffer.from("secret assertion", "utf8");
    const { encryptedBlob, iv, authTag } = encryptAes256Gcm(plaintext, TEST_KEY);

    const tamperedBlob = Buffer.from(encryptedBlob);
    tamperedBlob[0] = (tamperedBlob[0] ?? 0) ^ 0xff;
    expect(() => decryptAes256Gcm(tamperedBlob, iv, authTag, TEST_KEY)).toThrow();

    const tamperedTag = Buffer.from(authTag);
    tamperedTag[0] = (tamperedTag[0] ?? 0) ^ 0xff;
    expect(() => decryptAes256Gcm(encryptedBlob, iv, tamperedTag, TEST_KEY)).toThrow();

    expect(() => decryptAes256Gcm(encryptedBlob, iv, authTag, OTHER_KEY)).toThrow();
  });

  it("computes deterministic 66-char bytes32 SHA-256 hashes", () => {
    const h1 = sha256Bytes32("nexora-spec-v1");
    const h2 = sha256Bytes32("nexora-spec-v1");
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

describe("pino logger secret redaction", () => {
  it("redacts sensitive headers, keys, and hidden test payloads", () => {
    const chunks: string[] = [];
    const stream = new PassThrough();
    stream.on("data", (chunk: Buffer) => chunks.push(chunk.toString("utf8")));

    const logger = createLogger({ level: "info", destination: stream });
    logger.info(
      {
        req: { headers: { authorization: "Bearer secret-jwt", cookie: "sid=123" } },
        VAULT_MASTER_KEY: "super-secret-master-key",
        REFEREE_PRIVATE_KEY: "0xdeadbeef",
        hiddenTestsArchiveBase64: "c2VjcmV0"
      },
      "audit check"
    );

    const output = chunks.join("");
    expect(output).not.toContain("secret-jwt");
    expect(output).not.toContain("sid=123");
    expect(output).not.toContain("super-secret-master-key");
    expect(output).not.toContain("0xdeadbeef");
    expect(output).not.toContain("c2VjcmV0");
    expect(output).toContain("[REDACTED]");
  });
});

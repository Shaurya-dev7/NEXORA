import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { ValidationError } from "./errors.js";

const AES_ALGORITHM = "aes-256-gcm";
const IV_BYTE_LENGTH = 12;
const AUTH_TAG_BYTE_LENGTH = 16;
const MASTER_KEY_BYTE_LENGTH = 32;

export interface EncryptedPayload {
  encryptedBlob: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

function parseMasterKey(masterKeyHex: string): Buffer {
  const normalized = masterKeyHex.startsWith("0x") ? masterKeyHex.slice(2) : masterKeyHex;
  if (!/^[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new ValidationError("VAULT_MASTER_KEY must be a 64-character hex string (32 bytes)");
  }
  return Buffer.from(normalized, "hex");
}

/**
 * Computes content-addressed SHA-256 hash formatted as a 66-char 0x-prefixed bytes32 hex string.
 */
export function sha256Bytes32(input: Buffer | string): `0x${string}` {
  const digest = createHash("sha256").update(input).digest("hex");
  return `0x${digest}`;
}

/**
 * Encrypts confidential hidden test archives using AES-256-GCM with a fresh 12-byte IV.
 */
export function encryptAes256Gcm(plaintext: Buffer, masterKeyHex: string): EncryptedPayload {
  const key = parseMasterKey(masterKeyHex);
  if (key.length !== MASTER_KEY_BYTE_LENGTH) {
    throw new ValidationError("Invalid AES-256 master key byte length");
  }

  const iv = randomBytes(IV_BYTE_LENGTH);
  const cipher = createCipheriv(AES_ALGORITHM, key, iv);
  const encryptedBlob = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return { encryptedBlob, iv, authTag };
}

/**
 * Decrypts AES-256-GCM hidden test archives and verifies integrity via GCM authentication tag.
 */
export function decryptAes256Gcm(
  encryptedBlob: Buffer,
  iv: Buffer,
  authTag: Buffer,
  masterKeyHex: string
): Buffer {
  const key = parseMasterKey(masterKeyHex);
  if (iv.length !== IV_BYTE_LENGTH) {
    throw new ValidationError("Invalid AES-GCM IV byte length");
  }
  if (authTag.length !== AUTH_TAG_BYTE_LENGTH) {
    throw new ValidationError("Invalid AES-GCM auth tag byte length");
  }

  const decipher = createDecipheriv(AES_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encryptedBlob), decipher.final()]);
}

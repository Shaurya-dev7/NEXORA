import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { UnauthorizedError } from "../utils/errors.js";

declare module "fastify" {
  interface FastifyRequest {
    rawBody?: Buffer;
  }
}

function timingSafeCompareHex(expectedPrefixed: string, provided: string): boolean {
  const expectedBuf = Buffer.from(expectedPrefixed, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Verifies GitHub X-Hub-Signature-256 HMAC-SHA256 over the exact raw HTTP body.
 */
export function verifyGithubHmac(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=") || !secret) {
    return false;
  }
  const digest = createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeCompareHex(`sha256=${digest}`, signatureHeader);
}

/**
 * Verifies internal sandbox -> backend callback HMAC-SHA256 with replay timestamp window.
 */
export function verifyInternalCallbackHmac(
  timestampHeader: string | undefined,
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
  maxAgeSeconds = 300
): boolean {
  if (!timestampHeader || !signatureHeader || !signatureHeader.startsWith("sha256=") || !secret) {
    return false;
  }

  const ts = Number(timestampHeader);
  if (!Number.isInteger(ts)) {
    return false;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > maxAgeSeconds) {
    return false;
  }

  const digest = createHmac("sha256", secret)
    .update(`${timestampHeader}.`)
    .update(rawBody)
    .digest("hex");
  return timingSafeCompareHex(`sha256=${digest}`, signatureHeader);
}

/**
 * Registers a scoped JSON parser that preserves request.rawBody for HMAC verification.
 */
export function registerRawBodyJsonParser(scope: FastifyInstance): void {
  scope.addContentTypeParser(
    "application/json",
    { parseAs: "buffer" },
    (request: FastifyRequest, body: Buffer, done) => {
      request.rawBody = body;
      if (body.length === 0) {
        done(null, {});
        return;
      }
      try {
        const parsed = JSON.parse(body.toString("utf8")) as unknown;
        done(null, parsed);
      } catch (err) {
        done(err as Error, undefined);
      }
    }
  );
}

export function buildGithubWebhookGuard(webhookSecret: string | undefined) {
  return async function requireGithubWebhookHmac(
    request: FastifyRequest,
    _reply: FastifyReply
  ): Promise<void> {
    if (!webhookSecret) {
      throw new UnauthorizedError("GitHub webhook secret is not configured");
    }
    const sig = request.headers["x-hub-signature-256"];
    const header = Array.isArray(sig) ? sig[0] : sig;
    const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}), "utf8");

    if (!verifyGithubHmac(rawBody, header, webhookSecret)) {
      throw new UnauthorizedError("Invalid GitHub webhook HMAC signature");
    }
  };
}

export function buildCallbackHmacGuard(callbackSecret: string) {
  return async function requireCallbackHmac(
    request: FastifyRequest,
    _reply: FastifyReply
  ): Promise<void> {
    const sigHeader = request.headers["x-nexora-signature"];
    const tsHeader = request.headers["x-nexora-timestamp"];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
    const timestamp = Array.isArray(tsHeader) ? tsHeader[0] : tsHeader;
    const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}), "utf8");

    if (!verifyInternalCallbackHmac(timestamp, rawBody, signature, callbackSecret)) {
      throw new UnauthorizedError("Invalid or expired Referee callback signature");
    }
  };
}

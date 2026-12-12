import pino, { type DestinationStream, type Logger } from "pino";

const SENSITIVE_KEYS = [
  "authorization",
  "cookie",
  "VAULT_MASTER_KEY",
  "REFEREE_PRIVATE_KEY",
  "REFEREE_CALLBACK_SECRET",
  "GITHUB_PRIVATE_KEY",
  "GITHUB_WEBHOOK_SECRET",
  "PRIVY_APP_SECRET",
  "DATABASE_URL",
  "DIRECT_URL",
  "privateKey",
  "encryptedHiddenBlob",
  "hiddenTestsArchiveBase64",
  "hiddenTestsPayload",
  "hiddenTests",
  "authTag",
  "iv"
];

export const LOG_REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "headers.authorization",
  "headers.cookie",
  ...SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`])
];

export function createLogger(
  options: { level?: string; destination?: DestinationStream } = {}
): Logger {
  return pino(
    {
      level: options.level ?? (process.env.NODE_ENV === "test" ? "silent" : "info"),
      redact: {
        paths: LOG_REDACT_PATHS,
        censor: "[REDACTED]"
      },
      base: {
        service: "nexora-backend"
      },
      timestamp: pino.stdTimeFunctions.isoTime
    },
    options.destination
  );
}

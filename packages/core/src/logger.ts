import { type DestinationStream, type Logger, pino } from "pino";
import type { LogLevel } from "./env.js";

export interface CreateLoggerOptions {
  readonly level?: LogLevel | undefined;
  readonly runId?: string | undefined;
  readonly job?: string | undefined;
  readonly secrets?: readonly string[] | undefined;
  readonly destination?: DestinationStream | undefined;
}

const REDACTED = "[REDACTED]";

const REDACT_PATHS = [
  "apiKey",
  "*.apiKey",
  "*.*.apiKey",
  "api_key",
  "*.api_key",
  "*.*.api_key",
  "COINGECKO_API_KEY",
  "*.COINGECKO_API_KEY",
  "env.COINGECKO_API_KEY",
  "CRON_SECRET",
  "*.CRON_SECRET",
  "env.CRON_SECRET",
  "DATABASE_URL",
  "*.DATABASE_URL",
  "env.DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "*.DATABASE_URL_UNPOOLED",
  "env.DATABASE_URL_UNPOOLED",
  "DATABASE_URL_TEST",
  "*.DATABASE_URL_TEST",
  "env.DATABASE_URL_TEST",
  "connectionString",
  "*.connectionString",
  "databaseUrl",
  "*.databaseUrl",
  "authorization",
  "*.authorization",
  "headers.authorization",
  "headers.Authorization",
  'headers["x-cg-pro-api-key"]',
  'headers["x-cg-demo-api-key"]',
  "req.headers.authorization",
  'req.headers["x-cg-pro-api-key"]',
  'req.headers["x-cg-demo-api-key"]',
  "token",
  "*.token",
  "secret",
  "*.secret",
  "password",
  "*.password",
];

function collectKnownSecrets(extraSecrets?: readonly string[]): string[] {
  const envKeys = [
    process.env.COINGECKO_API_KEY,
    process.env.CRON_SECRET,
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_UNPOOLED,
    process.env.DATABASE_URL_TEST,
  ];

  const unique = new Set<string>();
  for (const candidate of [...envKeys, ...(extraSecrets ?? [])]) {
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (trimmed.length >= 4) {
        unique.add(trimmed);
      }
    }
  }

  return [...unique].sort((a, b) => b.length - a.length);
}

export function redactText(input: string, extraSecrets?: readonly string[]): string {
  let out = input;

  for (const secret of collectKnownSecrets(extraSecrets)) {
    out = out.replaceAll(secret, REDACTED);
    const jsonEscaped = JSON.stringify(secret).slice(1, -1);
    if (jsonEscaped !== secret) {
      out = out.replaceAll(jsonEscaped, REDACTED);
    }
  }

  // Redact Postgres user:password@ credentials in URLs
  out = out.replace(/(postgres(?:ql)?:\/\/[^:/\s"']+:)([^@/\s"']+)(@)/gi, `$1${REDACTED}$3`);

  // Redact Bearer tokens
  out = out.replace(/(Bearer\s+)([A-Za-z0-9._~+/-]+=*)/gi, `$1${REDACTED}`);

  // Redact query-string API keys and secrets
  out = out.replace(
    /((?:x_cg_pro_api_key|x_cg_demo_api_key|api_key|apiKey|token|secret)=)([^&\s"']+)/gi,
    `$1${REDACTED}`,
  );

  return out;
}

function redactError(err: Error, extraSecrets?: readonly string[]): Record<string, unknown> {
  const serialized = pino.stdSerializers.err(err);
  const sanitized: Record<string, unknown> = {
    ...serialized,
    message: redactText(err.message, extraSecrets),
  };
  if (typeof serialized.stack === "string") {
    sanitized.stack = redactText(serialized.stack, extraSecrets);
  }
  return sanitized;
}

export function createLogger(options: CreateLoggerOptions = {}): Logger {
  const base: Record<string, string> = { service: "flux" };
  if (options.runId !== undefined) {
    base.runId = options.runId;
  }
  if (options.job !== undefined) {
    base.job = options.job;
  }

  const loggerOptions: pino.LoggerOptions = {
    level: options.level ?? "info",
    base,
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: REDACT_PATHS,
      censor: REDACTED,
    },
    serializers: {
      err: (value: unknown) =>
        value instanceof Error ? redactError(value, options.secrets) : value,
      error: (value: unknown) =>
        value instanceof Error ? redactError(value, options.secrets) : value,
    },
    hooks: {
      streamWrite: (line: string) => redactText(line, options.secrets),
    },
  };

  if (options.destination !== undefined) {
    return pino(loggerOptions, options.destination);
  }

  return pino(loggerOptions);
}

export type FluxLogger = Logger;

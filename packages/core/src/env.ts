import { z } from "zod";
import { ConfigError, type ConfigIssue } from "./errors.js";

export const COINGECKO_BASE_URLS = {
  demo: "https://api.coingecko.com",
  pro: "https://pro-api.coingecko.com",
} as const;

export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];
export type CoinGeckoPlan = keyof typeof COINGECKO_BASE_URLS;
export type IngestInterval = "daily" | "hourly";

function emptyToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
}

function postgresUrlSchema(varName: string) {
  return z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? `${varName} is required`
          : `${varName} must be a valid Postgres connection URL`,
    })
    .trim()
    .min(1, `${varName} is required`)
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return (
          (parsed.protocol === "postgres:" || parsed.protocol === "postgresql:") &&
          parsed.hostname.length > 0
        );
      } catch {
        return false;
      }
    }, `${varName} must be a valid postgres:// or postgresql:// URL`);
}

function positiveIntFromEnv(
  varName: string,
  defaultValue: number,
  options?: { readonly min?: number; readonly max?: number },
) {
  const min = options?.min ?? 1;
  const max = options?.max ?? Number.MAX_SAFE_INTEGER;

  return z.preprocess(
    emptyToUndefined,
    z
      .union([z.number(), z.string()])
      .optional()
      .transform((val, ctx) => {
        if (val === undefined) {
          return defaultValue;
        }
        if (typeof val === "number") {
          if (!Number.isInteger(val) || val < min || val > max) {
            ctx.addIssue({
              code: "custom",
              message: `${varName} must be an integer between ${min} and ${max}`,
            });
            return z.NEVER;
          }
          return val;
        }
        const trimmed = val.trim();
        if (!/^\d+$/.test(trimmed)) {
          ctx.addIssue({
            code: "custom",
            message: `${varName} must be a positive integer`,
          });
          return z.NEVER;
        }
        const parsed = Number.parseInt(trimmed, 10);
        if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
          ctx.addIssue({
            code: "custom",
            message: `${varName} must be an integer between ${min} and ${max}`,
          });
          return z.NEVER;
        }
        return parsed;
      }),
  );
}

const rawEnvSchema = z
  .object({
    COINGECKO_API_KEY: z
      .string({
        error: () => "COINGECKO_API_KEY is required",
      })
      .trim()
      .min(1, "COINGECKO_API_KEY is required"),
    COINGECKO_PLAN: z.preprocess(
      emptyToUndefined,
      z.enum(["demo", "pro"], {
        error: () => 'COINGECKO_PLAN must be "demo" or "pro"',
      }),
    ),
    DATABASE_URL: postgresUrlSchema("DATABASE_URL"),
    DATABASE_URL_UNPOOLED: postgresUrlSchema("DATABASE_URL_UNPOOLED"),
    DATABASE_URL_TEST: z.preprocess(
      emptyToUndefined,
      postgresUrlSchema("DATABASE_URL_TEST").optional(),
    ),
    CRON_SECRET: z
      .string({
        error: () => "CRON_SECRET is required",
      })
      .trim()
      .min(1, "CRON_SECRET is required"),
    LOG_LEVEL: z.preprocess(
      emptyToUndefined,
      z
        .enum(LOG_LEVELS, {
          error: () => `LOG_LEVEL must be one of: ${LOG_LEVELS.join(", ")}`,
        })
        .default("info"),
    ),
    INGEST_INTERVAL: z.preprocess(
      emptyToUndefined,
      z
        .enum(["daily", "hourly"], {
          error: () => 'INGEST_INTERVAL must be "daily" or "hourly"',
        })
        .default("daily"),
    ),
    INGEST_MAX_CATEGORIES: positiveIntFromEnv("INGEST_MAX_CATEGORIES", 10, {
      min: 1,
      max: 200,
    }),
    INGEST_TIME_BUDGET_MS: positiveIntFromEnv("INGEST_TIME_BUDGET_MS", 240_000, {
      min: 1_000,
      max: 800_000,
    }),
    INGEST_DAILY_CREDIT_BUDGET: positiveIntFromEnv("INGEST_DAILY_CREDIT_BUDGET", 500, { min: 1 }),
    INGEST_MONTHLY_CREDIT_BUDGET: positiveIntFromEnv("INGEST_MONTHLY_CREDIT_BUDGET", 10_000, {
      min: 1,
    }),
    COINGECKO_RATE_LIMIT_PER_MIN: positiveIntFromEnv("COINGECKO_RATE_LIMIT_PER_MIN", 30, {
      min: 1,
      max: 1_000,
    }),
  })
  .superRefine((data, ctx) => {
    if (data.INGEST_DAILY_CREDIT_BUDGET > data.INGEST_MONTHLY_CREDIT_BUDGET) {
      ctx.addIssue({
        code: "custom",
        path: ["INGEST_DAILY_CREDIT_BUDGET"],
        message: "INGEST_DAILY_CREDIT_BUDGET cannot exceed INGEST_MONTHLY_CREDIT_BUDGET",
      });
    }
  })
  .transform((data) => ({
    ...data,
    COINGECKO_BASE_URL: COINGECKO_BASE_URLS[data.COINGECKO_PLAN],
  }));

export type EnvConfig = z.infer<typeof rawEnvSchema>;

const coinGeckoOnlySchema = z
  .object({
    COINGECKO_API_KEY: z
      .string({
        error: () => "COINGECKO_API_KEY is required",
      })
      .trim()
      .min(1, "COINGECKO_API_KEY is required"),
    COINGECKO_PLAN: z.preprocess(
      emptyToUndefined,
      z.enum(["demo", "pro"], {
        error: () => 'COINGECKO_PLAN must be "demo" or "pro"',
      }),
    ),
  })
  .transform((data) => ({
    ...data,
    COINGECKO_BASE_URL: COINGECKO_BASE_URLS[data.COINGECKO_PLAN],
  }));

export type CoinGeckoEnvConfig = z.infer<typeof coinGeckoOnlySchema>;

export type RawEnvInput = Record<string, string | undefined>;

export function parseCoinGeckoEnv(rawEnv: RawEnvInput = process.env): CoinGeckoEnvConfig {
  const result = coinGeckoOnlySchema.safeParse(rawEnv);
  if (result.success) {
    return result.data;
  }

  const issues: ConfigIssue[] = result.error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join(".") : "<env>",
    message: issue.message,
  }));

  throw new ConfigError(issues);
}

export function parseEnv(rawEnv: RawEnvInput = process.env): EnvConfig {
  const result = rawEnvSchema.safeParse(rawEnv);
  if (result.success) {
    return result.data;
  }

  const issues: ConfigIssue[] = result.error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join(".") : "<env>",
    message: issue.message,
  }));

  throw new ConfigError(issues);
}

export function validateServerStartupEnv(rawEnv: RawEnvInput = process.env): EnvConfig | null {
  if (rawEnv.NEXT_PHASE === "phase-production-build") {
    return null;
  }
  return parseEnv(rawEnv);
}

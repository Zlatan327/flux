export const PACKAGE_NAME = "@flux/core" as const;

export interface HealthPayload {
  ok: true;
  version: string;
  commit: string;
}

export function createHealthPayload(version: string, commit: string): HealthPayload {
  return {
    ok: true,
    version,
    commit,
  };
}

export {
  COINGECKO_BASE_URLS,
  type CoinGeckoEnvConfig,
  type CoinGeckoPlan,
  type EnvConfig,
  type IngestInterval,
  LOG_LEVELS,
  type LogLevel,
  parseCoinGeckoEnv,
  parseEnv,
  type RawEnvInput,
  validateServerStartupEnv,
} from "./env.js";
export {
  ConfigError,
  type ConfigIssue,
  ExternalApiError,
  type ExternalApiErrorOptions,
  FluxError,
  type FluxErrorCode,
  NotImplementedError,
  RateLimitError,
  type RateLimitErrorOptions,
  SchemaDriftError,
  type SchemaDriftErrorOptions,
} from "./errors.js";
export {
  type CreateLoggerOptions,
  createLogger,
  type FluxLogger,
  redactText,
} from "./logger.js";

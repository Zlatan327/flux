import { describe, expect, it } from "vitest";
import {
  COINGECKO_BASE_URLS,
  parseCoinGeckoEnv,
  parseEnv,
  validateServerStartupEnv,
} from "./env.js";
import { ConfigError } from "./errors.js";

const VALID_BASE_ENV = {
  COINGECKO_API_KEY: "cg_test_key_12345",
  COINGECKO_PLAN: "pro",
  DATABASE_URL: "postgresql://user:pass@ep-dev-pooler.neon.tech/flux?sslmode=require",
  DATABASE_URL_UNPOOLED: "postgresql://user:pass@ep-dev.neon.tech/flux?sslmode=require",
  CRON_SECRET: "super_long_cron_secret_value_for_tests",
};

describe("parseEnv", () => {
  it("parses valid pro config and derives pro-api base URL with defaults", () => {
    const config = parseEnv(VALID_BASE_ENV);

    expect(config.COINGECKO_PLAN).toBe("pro");
    expect(config.COINGECKO_BASE_URL).toBe(COINGECKO_BASE_URLS.pro);
    expect(config.COINGECKO_BASE_URL).toBe("https://pro-api.coingecko.com");
    expect(config.LOG_LEVEL).toBe("info");
    expect(config.INGEST_INTERVAL).toBe("daily");
    expect(config.INGEST_MAX_CATEGORIES).toBe(10);
    expect(config.INGEST_TIME_BUDGET_MS).toBe(240_000);
    expect(config.INGEST_DAILY_CREDIT_BUDGET).toBe(500);
    expect(config.INGEST_MONTHLY_CREDIT_BUDGET).toBe(10_000);
    expect(config.COINGECKO_RATE_LIMIT_PER_MIN).toBe(30);
    expect(config.DATABASE_URL_TEST).toBeUndefined();
  });

  it("parses valid demo config and derives api.coingecko.com base URL", () => {
    const config = parseEnv({
      ...VALID_BASE_ENV,
      COINGECKO_PLAN: "demo",
      DATABASE_URL_TEST: "postgres://user:pass@ep-test.neon.tech/flux",
      LOG_LEVEL: "debug",
      INGEST_INTERVAL: "hourly",
      INGEST_MAX_CATEGORIES: "25",
      INGEST_TIME_BUDGET_MS: "180000",
      INGEST_DAILY_CREDIT_BUDGET: "1000",
      INGEST_MONTHLY_CREDIT_BUDGET: "25000",
      COINGECKO_RATE_LIMIT_PER_MIN: "60",
    });

    expect(config.COINGECKO_PLAN).toBe("demo");
    expect(config.COINGECKO_BASE_URL).toBe("https://api.coingecko.com");
    expect(config.DATABASE_URL_TEST).toBe("postgres://user:pass@ep-test.neon.tech/flux");
    expect(config.LOG_LEVEL).toBe("debug");
    expect(config.INGEST_INTERVAL).toBe("hourly");
    expect(config.INGEST_MAX_CATEGORIES).toBe(25);
    expect(config.INGEST_TIME_BUDGET_MS).toBe(180_000);
    expect(config.INGEST_DAILY_CREDIT_BUDGET).toBe(1000);
    expect(config.INGEST_MONTHLY_CREDIT_BUDGET).toBe(25_000);
    expect(config.COINGECKO_RATE_LIMIT_PER_MIN).toBe(60);
  });

  it("treats empty optional values as undefined so defaults apply", () => {
    const config = parseEnv({
      ...VALID_BASE_ENV,
      DATABASE_URL_TEST: "   ",
      LOG_LEVEL: "",
      INGEST_MAX_CATEGORIES: "",
    });

    expect(config.DATABASE_URL_TEST).toBeUndefined();
    expect(config.LOG_LEVEL).toBe("info");
    expect(config.INGEST_MAX_CATEGORIES).toBe(10);
  });

  it("throws a single ConfigError listing every missing variable", () => {
    let thrown: unknown;
    try {
      parseEnv({});
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConfigError);
    const configError = thrown as ConfigError;
    const paths = configError.issues.map((issue) => issue.path);
    expect(paths).toContain("COINGECKO_API_KEY");
    expect(paths).toContain("COINGECKO_PLAN");
    expect(paths).toContain("DATABASE_URL");
    expect(paths).toContain("DATABASE_URL_UNPOOLED");
    expect(paths).toContain("CRON_SECRET");
    expect(configError.message).toContain("COINGECKO_API_KEY");
    expect(configError.message).toContain("COINGECKO_PLAN");
    expect(configError.message).toContain("DATABASE_URL");
    expect(configError.message).toContain("DATABASE_URL_UNPOOLED");
    expect(configError.message).toContain("CRON_SECRET");
  });

  it("rejects invalid values and never echoes raw secret input in ConfigError", () => {
    let thrown: unknown;
    try {
      parseEnv({
        ...VALID_BASE_ENV,
        COINGECKO_PLAN: "enterprise",
        DATABASE_URL: "http://user:top_secret_pw@not-postgres.example.com/db",
        INGEST_MAX_CATEGORIES: "-5",
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConfigError);
    const configError = thrown as ConfigError;
    const paths = configError.issues.map((issue) => issue.path);
    expect(paths).toContain("COINGECKO_PLAN");
    expect(paths).toContain("DATABASE_URL");
    expect(paths).toContain("INGEST_MAX_CATEGORIES");
    expect(configError.message).not.toContain("top_secret_pw");
    expect(configError.message).not.toContain("cg_test_key_12345");
  });

  it("rejects daily credit budget exceeding monthly credit budget", () => {
    let thrown: unknown;
    try {
      parseEnv({
        ...VALID_BASE_ENV,
        INGEST_DAILY_CREDIT_BUDGET: "20000",
        INGEST_MONTHLY_CREDIT_BUDGET: "10000",
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConfigError);
    const configError = thrown as ConfigError;
    expect(configError.issues.map((issue) => issue.path)).toContain("INGEST_DAILY_CREDIT_BUDGET");
  });

  it("skips startup validation only during Next production build phase", () => {
    expect(validateServerStartupEnv({ NEXT_PHASE: "phase-production-build" })).toBeNull();
    expect(() => validateServerStartupEnv({ NEXT_PHASE: "phase-production-server" })).toThrow(
      ConfigError,
    );
  });
});

describe("parseCoinGeckoEnv", () => {
  it("parses only COINGECKO_API_KEY and COINGECKO_PLAN without requiring DB vars", () => {
    const cg = parseCoinGeckoEnv({
      COINGECKO_API_KEY: "cg_probe_key",
      COINGECKO_PLAN: "pro",
    });

    expect(cg.COINGECKO_API_KEY).toBe("cg_probe_key");
    expect(cg.COINGECKO_PLAN).toBe("pro");
    expect(cg.COINGECKO_BASE_URL).toBe("https://pro-api.coingecko.com");
  });

  it("throws ConfigError when CoinGecko env vars are missing", () => {
    expect(() => parseCoinGeckoEnv({})).toThrow(ConfigError);
  });
});

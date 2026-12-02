import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ConfigError,
  ExternalApiError,
  FluxError,
  NotImplementedError,
  RateLimitError,
  SchemaDriftError,
} from "./errors.js";

describe("FluxError hierarchy", () => {
  it("constructs ConfigError with formatted multi-issue summary", () => {
    const err = new ConfigError([
      { path: "COINGECKO_API_KEY", message: "Required" },
      { path: "DATABASE_URL", message: "Invalid URL" },
    ]);

    expect(err).toBeInstanceOf(FluxError);
    expect(err).toBeInstanceOf(ConfigError);
    expect(err.code).toBe("CONFIG_ERROR");
    expect(err.name).toBe("ConfigError");
    expect(err.issues).toHaveLength(2);
    expect(err.message).toContain("COINGECKO_API_KEY");
    expect(err.message).toContain("DATABASE_URL");
  });

  it("constructs ExternalApiError with status, endpoint, and retryable flag", () => {
    const err = new ExternalApiError({
      status: 503,
      endpoint: "/api/v3/coins/categories",
      retryable: true,
      bodySnippet: "upstream busy",
    });

    expect(err).toBeInstanceOf(FluxError);
    expect(err.code).toBe("EXTERNAL_API_ERROR");
    expect(err.status).toBe(503);
    expect(err.endpoint).toBe("/api/v3/coins/categories");
    expect(err.retryable).toBe(true);
    expect(err.bodySnippet).toBe("upstream busy");
  });

  it("constructs SchemaDriftError from Zod v4 issues and sample", () => {
    const parsed = z.object({ id: z.string(), market_cap: z.number() }).safeParse({
      id: 123,
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;

    const err = new SchemaDriftError({
      endpoint: "/api/v3/coins/categories",
      zodIssues: parsed.error.issues,
      sample: { id: 123 },
    });

    expect(err).toBeInstanceOf(FluxError);
    expect(err.code).toBe("SCHEMA_DRIFT_ERROR");
    expect(err.endpoint).toBe("/api/v3/coins/categories");
    expect(err.zodIssues.length).toBeGreaterThanOrEqual(1);
    expect(err.sample).toEqual({ id: 123 });
    expect(err.message).toContain("/api/v3/coins/categories");
  });

  it("constructs RateLimitError and NotImplementedError", () => {
    const rateErr = new RateLimitError({
      endpoint: "/api/v3/search/trending",
      retryAfterMs: 5000,
    });
    expect(rateErr).toBeInstanceOf(FluxError);
    expect(rateErr.code).toBe("RATE_LIMIT_ERROR");
    expect(rateErr.status).toBe(429);
    expect(rateErr.retryAfterMs).toBe(5000);

    const notImpl = new NotImplementedError("ingest.backfill");
    expect(notImpl).toBeInstanceOf(FluxError);
    expect(notImpl.code).toBe("NOT_IMPLEMENTED");
    expect(notImpl.feature).toBe("ingest.backfill");
    expect(notImpl.message).toContain("ingest.backfill");
  });
});

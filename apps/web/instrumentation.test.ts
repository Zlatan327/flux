import { ConfigError } from "@flux/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "./instrumentation.js";

describe("instrumentation register", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("throws ConfigError on nodejs startup when required env variables are missing", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    vi.stubEnv("COINGECKO_API_KEY", "");
    vi.stubEnv("COINGECKO_PLAN", "");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("DATABASE_URL_UNPOOLED", "");
    vi.stubEnv("CRON_SECRET", "");

    await expect(register()).rejects.toBeInstanceOf(ConfigError);
  });

  it("succeeds on nodejs startup when required env variables are valid", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    vi.stubEnv("COINGECKO_API_KEY", "test-key");
    vi.stubEnv("COINGECKO_PLAN", "pro");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@ep-pool.neon.tech/flux?sslmode=require");
    vi.stubEnv(
      "DATABASE_URL_UNPOOLED",
      "postgresql://user:pass@ep-direct.neon.tech/flux?sslmode=require",
    );
    vi.stubEnv("CRON_SECRET", "test-cron-secret-value");

    await expect(register()).resolves.toBeUndefined();
  });

  it("skips validation during next production build phase", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("COINGECKO_API_KEY", "");

    await expect(register()).resolves.toBeUndefined();
  });
});

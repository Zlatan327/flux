import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "./instrumentation.js";

describe("instrumentation register", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("logs a single ConfigError message without crashing startup when required env variables are missing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    vi.stubEnv("COINGECKO_API_KEY", "");
    vi.stubEnv("COINGECKO_PLAN", "");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("DATABASE_URL_UNPOOLED", "");
    vi.stubEnv("CRON_SECRET", "");

    await expect(register()).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = String(errorSpy.mock.calls[0]?.[0] ?? "");
    expect(logged).toContain("Invalid environment configuration");
    expect(logged).toContain("COINGECKO_API_KEY");
    expect(logged).toContain("DATABASE_URL");
  });

  it("succeeds silently on nodejs startup when required env variables are valid", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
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
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("skips validation during next production build phase", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("COINGECKO_API_KEY", "");

    await expect(register()).resolves.toBeUndefined();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

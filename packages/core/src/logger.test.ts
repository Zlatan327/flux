import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createLogger, redactText } from "./logger.js";

function createMemoryDestination(): {
  stream: Writable;
  lines: () => Record<string, unknown>[];
  raw: () => string;
} {
  let buffer = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      buffer += chunk.toString("utf8");
      callback();
    },
  });

  return {
    stream,
    raw: () => buffer,
    lines: () =>
      buffer
        .trim()
        .split("\n")
        .filter((line) => line.length > 0)
        .map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

describe("createLogger", () => {
  it("attaches runId and job bindings as structured JSON", () => {
    const dest = createMemoryDestination();
    const logger = createLogger({
      level: "info",
      runId: "run-123",
      job: "ingest-daily",
      destination: dest.stream,
    });

    logger.info({ categoryCount: 12 }, "starting ingestion");

    const entries = dest.lines();
    expect(entries).toHaveLength(1);
    const first = entries[0];
    expect(first?.service).toBe("flux");
    expect(first?.runId).toBe("run-123");
    expect(first?.job).toBe("ingest-daily");
    expect(first?.categoryCount).toBe(12);
    expect(first?.msg).toBe("starting ingestion");
  });

  it("redacts API keys, cron secrets, headers, and connection strings everywhere", () => {
    const apiKey = "CG-SECRET-API-KEY-987654";
    const cronSecret = "cron-secret-value-abcdef";
    const dbUrl =
      "postgresql://neondb_owner:pg_secret_pass_xyz@ep-cool-host.neon.tech/flux?sslmode=require";

    const dest = createMemoryDestination();
    const logger = createLogger({
      level: "debug",
      runId: "run-redact",
      job: "probe",
      secrets: [apiKey, cronSecret, dbUrl],
      destination: dest.stream,
    });

    logger.info(
      {
        apiKey,
        COINGECKO_API_KEY: apiKey,
        CRON_SECRET: cronSecret,
        DATABASE_URL: dbUrl,
        connectionString: dbUrl,
        headers: {
          authorization: `Bearer ${cronSecret}`,
          "x-cg-pro-api-key": apiKey,
          "x-cg-demo-api-key": apiKey,
        },
        url: `https://pro-api.coingecko.com/api/v3/ping?x_cg_pro_api_key=${apiKey}`,
      },
      `Attempted call with ${apiKey} and ${cronSecret}`,
    );

    logger.error(
      {
        err: new Error(`Connection failed for ${dbUrl}`),
      },
      "database failure",
    );

    const output = dest.raw();
    expect(output).not.toContain(apiKey);
    expect(output).not.toContain(cronSecret);
    expect(output).not.toContain("pg_secret_pass_xyz");
    expect(output).not.toContain(dbUrl);
    expect(output).toContain("[REDACTED]");

    // Every emitted log line must remain valid JSON after streamWrite redaction.
    const parsed = dest.lines();
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.apiKey).toBe("[REDACTED]");
    expect(parsed[0]?.DATABASE_URL).toBe("[REDACTED]");
    expect(parsed[1]?.err).toBeDefined();
  });

  it("redacts database passwords and query secrets even without explicit secret list", () => {
    const sanitized = redactText(
      "Failed GET https://api.coingecko.com/api/v3/ping?x_cg_demo_api_key=demoSecret123 against postgres://admin:inlinePass99@db.example.com:5432/flux with Bearer bearerTok77",
    );

    expect(sanitized).not.toContain("demoSecret123");
    expect(sanitized).not.toContain("inlinePass99");
    expect(sanitized).not.toContain("bearerTok77");
    expect(sanitized).toContain("[REDACTED]");
  });
});

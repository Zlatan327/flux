import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  COINGECKO_BASE_URLS,
  type CoinGeckoEnvConfig,
  parseCoinGeckoEnv,
  redactText,
} from "@flux/core";

interface ProbeRecord {
  readonly timestamp: string;
  readonly probeName: string;
  readonly endpoint: string;
  readonly method: "GET";
  readonly requestUrl: string;
  readonly status: number;
  readonly ok: boolean;
  readonly latencyMs: number;
  readonly headers: Record<string, string>;
  readonly body: unknown;
}

const REQUEST_TIMEOUT_MS = 20_000;

function loadEnvLocalIfPresent(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

function authHeaderName(plan: CoinGeckoEnvConfig["COINGECKO_PLAN"]): string {
  return plan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key";
}

function timestampSlug(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function sanitizeJsonValue(value: unknown, secrets: readonly string[]): unknown {
  if (typeof value === "string") {
    return redactText(value, secrets);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonValue(item, secrets));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = sanitizeJsonValue(v, secrets);
    }
    return out;
  }
  return value;
}

function collectHeaders(headers: Headers, secrets: readonly string[]): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((val, key) => {
    result[key] = redactText(val, secrets);
  });
  return result;
}

async function saveProbeRecord(endpointDir: string, record: ProbeRecord): Promise<string> {
  const dirPath = path.resolve(process.cwd(), "docs", "api-probes", endpointDir);
  await mkdir(dirPath, { recursive: true });
  const filePath = path.join(dirPath, `${timestampSlug()}.json`);
  const serialized = `${JSON.stringify(record, null, 2)}\n`;
  await writeFile(filePath, serialized, "utf8");
  return path.relative(process.cwd(), filePath).replaceAll("\\", "/");
}

async function executeProbe(options: {
  readonly probeName: string;
  readonly endpointDir: string;
  readonly url: string;
  readonly headers?: Record<string, string>;
  readonly secrets: readonly string[];
}): Promise<{ readonly record: ProbeRecord; readonly savedPath: string }> {
  const startedAt = performance.now();
  const response = await fetch(options.url, {
    method: "GET",
    headers: {
      accept: "application/json",
      ...(options.headers ?? {}),
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const latencyMs = Math.round(performance.now() - startedAt);
  const rawText = await response.text();
  const redactedText = redactText(rawText, options.secrets);

  let parsedBody: unknown = redactedText;
  try {
    parsedBody = sanitizeJsonValue(JSON.parse(redactedText), options.secrets);
  } catch {
    // Keep non-JSON text body as redacted string
  }

  const parsedUrl = new URL(options.url);
  const record: ProbeRecord = {
    timestamp: new Date().toISOString(),
    probeName: options.probeName,
    endpoint: parsedUrl.pathname,
    method: "GET",
    requestUrl: redactText(options.url, options.secrets),
    status: response.status,
    ok: response.ok,
    latencyMs,
    headers: collectHeaders(response.headers, options.secrets),
    body: parsedBody,
  };

  const savedPath = await saveProbeRecord(options.endpointDir, record);
  console.log(
    JSON.stringify({
      probeName: options.probeName,
      endpoint: parsedUrl.pathname,
      status: response.status,
      latencyMs,
      savedPath,
    }),
  );
  return { record, savedPath };
}

async function runRateLimitProbe(
  env: CoinGeckoEnvConfig,
  maxRequests: number,
  concurrency: number,
): Promise<void> {
  const url = `${env.COINGECKO_BASE_URL}/api/v3/ping`;
  const headers = {
    accept: "application/json",
    [authHeaderName(env.COINGECKO_PLAN)]: env.COINGECKO_API_KEY,
  };
  const secrets = [env.COINGECKO_API_KEY];
  const startedAt = performance.now();
  const statusCounts: Record<string, number> = {};
  let sent = 0;
  let stop = false;
  let first429:
    | {
        readonly atRequest: number;
        readonly elapsedMs: number;
        readonly headers: Record<string, string>;
        readonly body: unknown;
      }
    | undefined;

  async function worker(): Promise<void> {
    while (!stop) {
      const idx = sent + 1;
      if (idx > maxRequests) {
        return;
      }
      sent = idx;
      const res = await fetch(url, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const key = String(res.status);
      statusCounts[key] = (statusCounts[key] ?? 0) + 1;
      if (res.status === 429 && !first429) {
        stop = true;
        const text = redactText(await res.text(), secrets);
        let body: unknown = text;
        try {
          body = sanitizeJsonValue(JSON.parse(text), secrets);
        } catch {
          // keep text
        }
        first429 = {
          atRequest: idx,
          elapsedMs: Math.round(performance.now() - startedAt),
          headers: collectHeaders(res.headers, secrets),
          body,
        };
      } else {
        await res.arrayBuffer();
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, async () => worker()));
  const totalElapsedMs = Math.round(performance.now() - startedAt);
  const achievedRpm = totalElapsedMs > 0 ? Math.round((sent / totalElapsedMs) * 60_000) : 0;

  const summary = {
    timestamp: new Date().toISOString(),
    probeName: "rate-limit",
    endpoint: "/api/v3/ping",
    method: "GET" as const,
    requestUrl: redactText(url, secrets),
    status: first429 ? 429 : 200,
    ok: first429 === undefined,
    latencyMs: totalElapsedMs,
    headers: first429?.headers ?? {},
    body: {
      maxRequests,
      concurrency,
      totalRequestsSent: sent,
      totalElapsedMs,
      achievedRpm,
      statusCounts,
      first429,
    },
  };

  const savedPath = await saveProbeRecord("rate-limit", summary);
  console.log(
    JSON.stringify({
      probeName: "rate-limit",
      totalRequestsSent: sent,
      totalElapsedMs,
      achievedRpm,
      statusCounts,
      first429AtRequest: first429?.atRequest ?? null,
      savedPath,
    }),
  );
}

function printHelp(): void {
  console.log(
    [
      "Usage: pnpm probe <name> [options]",
      "",
      "Probe names:",
      "  key                      GET /api/v3/key",
      "  categories               GET /api/v3/coins/categories",
      "  category-coins           GET /api/v3/coins/markets?category=...&price_change_percentage=24h,7d,30d",
      "  trending                 GET /api/v3/search/trending",
      "  market-chart             GET /api/v3/coins/<coin>/market_chart?vs_currency=usd&days=<days>",
      "  onchain-networks         GET /api/v3/onchain/networks",
      "  onchain-trending-pools   GET /api/v3/onchain/networks/<network>/trending_pools",
      "  onchain-top-pools        GET /api/v3/onchain/networks/<network>/pools",
      "  onchain-pool-detail      GET /api/v3/onchain/networks/<network>/pools/<pool>",
      "  onchain-categories       GET /api/v3/onchain/categories",
      "  onchain-category-pools   GET /api/v3/onchain/categories/<category>/pools",
      "  errors                   Missing key, wrong host, wrong header, invalid parameters",
      "  rate-limit               Controlled burst on /api/v3/ping until 429 or cap",
      "  custom                   Arbitrary GET path via --path=/api/v3/...",
      "",
      "Options:",
      "  --category=<id>          Category ID (default: solana-ecosystem)",
      "  --coin=<id>              Coin ID (default: solana)",
      "  --days=<n|max>           Days for market_chart (default: 365)",
      "  --interval=<daily>       Optional interval query param for market_chart",
      "  --network=<id>           On-chain network ID (default: solana)",
      "  --pool=<address>         Pool address for onchain-pool-detail",
      "  --page=<n>               Page number (default: 1)",
      "  --per-page=<n>           Page size for coins/markets (default: 100)",
      "  --path=<path>            Relative API path for custom probe",
      "  --max-requests=<n>       Max requests for rate-limit probe (default: 650)",
      "  --concurrency=<n>        Concurrency for rate-limit probe (default: 40)",
    ].join("\n"),
  );
}

async function main(): Promise<void> {
  loadEnvLocalIfPresent();

  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      category: { type: "string", default: "solana-ecosystem" },
      coin: { type: "string", default: "solana" },
      days: { type: "string", default: "365" },
      interval: { type: "string" },
      network: { type: "string", default: "solana" },
      pool: { type: "string" },
      page: { type: "string", default: "1" },
      "per-page": { type: "string", default: "100" },
      path: { type: "string" },
      "max-requests": { type: "string", default: "650" },
      concurrency: { type: "string", default: "40" },
    },
  });

  const probeName = positionals[0];
  if (values.help || !probeName) {
    printHelp();
    process.exitCode = values.help ? 0 : 1;
    return;
  }

  const env = parseCoinGeckoEnv(process.env);
  const secrets = [env.COINGECKO_API_KEY];
  const authHeaders = {
    [authHeaderName(env.COINGECKO_PLAN)]: env.COINGECKO_API_KEY,
  };
  const base = `${env.COINGECKO_BASE_URL}/api/v3`;

  switch (probeName) {
    case "key": {
      await executeProbe({
        probeName,
        endpointDir: "key",
        url: `${base}/key`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "categories": {
      await executeProbe({
        probeName,
        endpointDir: "coins-categories",
        url: `${base}/coins/categories`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "category-coins": {
      const params = new URLSearchParams({
        vs_currency: "usd",
        category: values.category,
        order: "market_cap_desc",
        per_page: values["per-page"],
        page: values.page,
        price_change_percentage: "24h,7d,30d",
      });
      await executeProbe({
        probeName,
        endpointDir: "coins-markets",
        url: `${base}/coins/markets?${params.toString()}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "trending": {
      await executeProbe({
        probeName,
        endpointDir: "search-trending",
        url: `${base}/search/trending`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "market-chart": {
      const params = new URLSearchParams({
        vs_currency: "usd",
        days: values.days,
      });
      if (values.interval) {
        params.set("interval", values.interval);
      }
      await executeProbe({
        probeName,
        endpointDir: "market-chart",
        url: `${base}/coins/${encodeURIComponent(values.coin)}/market_chart?${params.toString()}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "onchain-networks": {
      const params = new URLSearchParams({ page: values.page });
      await executeProbe({
        probeName,
        endpointDir: "onchain-networks",
        url: `${base}/onchain/networks?${params.toString()}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "onchain-trending-pools": {
      const params = new URLSearchParams({ page: values.page });
      await executeProbe({
        probeName,
        endpointDir: `onchain-trending-pools-${values.network}`,
        url: `${base}/onchain/networks/${encodeURIComponent(values.network)}/trending_pools?${params.toString()}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "onchain-top-pools": {
      const params = new URLSearchParams({ page: values.page });
      await executeProbe({
        probeName,
        endpointDir: `onchain-top-pools-${values.network}`,
        url: `${base}/onchain/networks/${encodeURIComponent(values.network)}/pools?${params.toString()}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "onchain-pool-detail": {
      if (!values.pool) {
        throw new Error("--pool=<address> is required for onchain-pool-detail");
      }
      await executeProbe({
        probeName,
        endpointDir: `onchain-pool-detail-${values.network}`,
        url: `${base}/onchain/networks/${encodeURIComponent(values.network)}/pools/${encodeURIComponent(values.pool)}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "onchain-categories": {
      const params = new URLSearchParams({ page: values.page });
      await executeProbe({
        probeName,
        endpointDir: "onchain-categories",
        url: `${base}/onchain/categories?${params.toString()}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "onchain-category-pools": {
      const params = new URLSearchParams({ page: values.page });
      await executeProbe({
        probeName,
        endpointDir: `onchain-category-pools-${values.category}`,
        url: `${base}/onchain/categories/${encodeURIComponent(values.category)}/pools?${params.toString()}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "errors": {
      const wrongPlan = env.COINGECKO_PLAN === "pro" ? "demo" : "pro";
      const wrongBase = `${COINGECKO_BASE_URLS[wrongPlan]}/api/v3`;
      const wrongHeader = authHeaderName(wrongPlan);

      await executeProbe({
        probeName: "error-missing-key",
        endpointDir: "errors",
        url: `${base}/coins/categories`,
        secrets,
      });
      await executeProbe({
        probeName: "error-wrong-host",
        endpointDir: "errors",
        url: `${wrongBase}/coins/categories`,
        headers: authHeaders,
        secrets,
      });
      await executeProbe({
        probeName: "error-wrong-host-demo-header",
        endpointDir: "errors",
        url: `${wrongBase}/coins/categories`,
        headers: { [wrongHeader]: env.COINGECKO_API_KEY },
        secrets,
      });
      await executeProbe({
        probeName: "error-wrong-host-demo-onchain",
        endpointDir: "errors",
        url: `${wrongBase}/onchain/networks/solana/pools`,
        headers: { [wrongHeader]: env.COINGECKO_API_KEY },
        secrets,
      });
      await executeProbe({
        probeName: "error-wrong-header",
        endpointDir: "errors",
        url: `${base}/coins/categories`,
        headers: { [wrongHeader]: env.COINGECKO_API_KEY },
        secrets,
      });
      await executeProbe({
        probeName: "error-invalid-param",
        endpointDir: "errors",
        url: `${base}/coins/markets?vs_currency=not_a_real_currency&category=not_a_real_category`,
        headers: authHeaders,
        secrets,
      });
      await executeProbe({
        probeName: "error-invalid-pool",
        endpointDir: "errors",
        url: `${base}/onchain/networks/solana/pools/invalid_pool_address_000`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    case "rate-limit": {
      const maxRequests = Number.parseInt(values["max-requests"], 10);
      const concurrency = Number.parseInt(values.concurrency, 10);
      await runRateLimitProbe(env, maxRequests, concurrency);
      return;
    }
    case "custom": {
      if (!values.path?.startsWith("/")) {
        throw new Error("--path=/api/v3/... is required for custom probe");
      }
      await executeProbe({
        probeName: "custom",
        endpointDir: "custom",
        url: `${env.COINGECKO_BASE_URL}${values.path}`,
        headers: authHeaders,
        secrets,
      });
      return;
    }
    default: {
      console.error(`Unknown probe name: ${probeName}`);
      printHelp();
      process.exitCode = 1;
    }
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
  console.error(redactText(message));
  process.exitCode = 1;
});

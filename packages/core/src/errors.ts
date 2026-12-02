import type { z } from "zod";

export type FluxErrorCode =
  | "CONFIG_ERROR"
  | "EXTERNAL_API_ERROR"
  | "SCHEMA_DRIFT_ERROR"
  | "RATE_LIMIT_ERROR"
  | "NOT_IMPLEMENTED";

export interface ConfigIssue {
  readonly path: string;
  readonly message: string;
}

export abstract class FluxError extends Error {
  abstract readonly code: FluxErrorCode;

  constructor(message: string, options?: { readonly cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
  }
}

export class ConfigError extends FluxError {
  readonly code = "CONFIG_ERROR" as const;
  readonly issues: readonly ConfigIssue[];

  constructor(issues: readonly ConfigIssue[], message?: string) {
    const formatted =
      message ??
      [
        `Invalid environment configuration (${issues.length} ${issues.length === 1 ? "issue" : "issues"}):`,
        ...issues.map((issue) => `  - ${issue.path}: ${issue.message}`),
      ].join("\n");
    super(formatted);
    this.issues = issues;
  }
}

export interface ExternalApiErrorOptions {
  readonly status: number;
  readonly endpoint: string;
  readonly retryable: boolean;
  readonly message?: string | undefined;
  readonly bodySnippet?: string | undefined;
  readonly cause?: unknown;
}

export class ExternalApiError extends FluxError {
  readonly code = "EXTERNAL_API_ERROR" as const;
  readonly status: number;
  readonly endpoint: string;
  readonly retryable: boolean;
  readonly bodySnippet?: string | undefined;

  constructor(options: ExternalApiErrorOptions) {
    super(
      options.message ?? `External API request failed (${options.status}) for ${options.endpoint}`,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.status = options.status;
    this.endpoint = options.endpoint;
    this.retryable = options.retryable;
    if (options.bodySnippet !== undefined) {
      this.bodySnippet = options.bodySnippet;
    }
  }
}

export interface SchemaDriftErrorOptions {
  readonly endpoint: string;
  readonly zodIssues: readonly z.core.$ZodIssue[];
  readonly sample: unknown;
  readonly message?: string | undefined;
  readonly cause?: unknown;
}

export class SchemaDriftError extends FluxError {
  readonly code = "SCHEMA_DRIFT_ERROR" as const;
  readonly endpoint: string;
  readonly zodIssues: readonly z.core.$ZodIssue[];
  readonly sample: unknown;

  constructor(options: SchemaDriftErrorOptions) {
    const issueSummary = options.zodIssues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`)
      .join("; ");
    super(
      options.message ??
        `Schema drift detected on ${options.endpoint} (${options.zodIssues.length} ${options.zodIssues.length === 1 ? "issue" : "issues"}): ${issueSummary}`,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.endpoint = options.endpoint;
    this.zodIssues = options.zodIssues;
    this.sample = options.sample;
  }
}

export interface RateLimitErrorOptions {
  readonly endpoint: string;
  readonly status?: number | undefined;
  readonly retryAfterMs?: number | undefined;
  readonly message?: string | undefined;
  readonly cause?: unknown;
}

export class RateLimitError extends FluxError {
  readonly code = "RATE_LIMIT_ERROR" as const;
  readonly endpoint: string;
  readonly status: number;
  readonly retryAfterMs?: number | undefined;

  constructor(options: RateLimitErrorOptions) {
    super(
      options.message ?? `Rate limit exceeded for ${options.endpoint}`,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.endpoint = options.endpoint;
    this.status = options.status ?? 429;
    if (options.retryAfterMs !== undefined) {
      this.retryAfterMs = options.retryAfterMs;
    }
  }
}

export class NotImplementedError extends FluxError {
  readonly code = "NOT_IMPLEMENTED" as const;
  readonly feature?: string | undefined;

  constructor(feature?: string, message?: string) {
    super(
      message ??
        (feature ? `Not implemented: ${feature}` : "This operation is not implemented yet"),
    );
    if (feature !== undefined) {
      this.feature = feature;
    }
  }
}

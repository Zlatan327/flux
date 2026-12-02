import { createHealthPayload } from "@flux/core";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET(): NextResponse {
  const version = process.env.APP_VERSION ?? process.env.npm_package_version ?? "0.1.0";
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ??
    process.env.GITHUB_SHA?.slice(0, 7) ??
    process.env.APP_COMMIT ??
    "unknown";

  return NextResponse.json(createHealthPayload(version, commit));
}

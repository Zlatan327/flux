import { execSync } from "node:child_process";
import type { NextConfig } from "next";
import pkg from "./package.json" with { type: "json" };

function resolveGitCommit(): string {
  const fromEnv =
    process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? process.env.APP_COMMIT;
  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv.trim().slice(0, 7);
  }

  try {
    return execSync("git rev-parse --short HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString("utf8")
      .trim();
  } catch {
    return "unknown";
  }
}

const nextConfig: NextConfig = {
  transpilePackages: ["@flux/core"],
  env: {
    APP_VERSION: pkg.version,
    APP_COMMIT: resolveGitCommit(),
  },
};

export default nextConfig;

import { describe, expect, it } from "vitest";
import { GET } from "./route.js";

describe("GET /api/health", () => {
  it("returns ok, version, and commit", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      version: string;
      commit: string;
    };
    expect(body.ok).toBe(true);
    expect(typeof body.version).toBe("string");
    expect(body.version.length).toBeGreaterThan(0);
    expect(typeof body.commit).toBe("string");
    expect(body.commit.length).toBeGreaterThan(0);
  });
});

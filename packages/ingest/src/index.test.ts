import { describe, expect, it } from "vitest";
import { getPackageDependencies, PACKAGE_NAME } from "./index.js";

describe("@flux/ingest", () => {
  it("resolves workspace dependencies", () => {
    expect(PACKAGE_NAME).toBe("@flux/ingest");
    expect(getPackageDependencies()).toEqual([
      "@flux/ingest",
      "@flux/core",
      "@flux/coingecko",
      "@flux/db",
    ]);
  });
});

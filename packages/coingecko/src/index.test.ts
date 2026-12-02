import { describe, expect, it } from "vitest";
import { getPackageDependencies, PACKAGE_NAME } from "./index.js";

describe("@flux/coingecko", () => {
  it("resolves workspace dependency on @flux/core", () => {
    expect(PACKAGE_NAME).toBe("@flux/coingecko");
    expect(getPackageDependencies()).toEqual(["@flux/coingecko", "@flux/core"]);
  });
});

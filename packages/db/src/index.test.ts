import { describe, expect, it } from "vitest";
import { getPackageDependencies, PACKAGE_NAME } from "./index.js";

describe("@flux/db", () => {
  it("resolves workspace dependency on @flux/core", () => {
    expect(PACKAGE_NAME).toBe("@flux/db");
    expect(getPackageDependencies()).toEqual(["@flux/db", "@flux/core"]);
  });
});

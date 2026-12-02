import { describe, expect, it } from "vitest";
import { createHealthPayload, PACKAGE_NAME } from "./index.js";

describe("@flux/core", () => {
  it("exposes package identity and builds a health payload", () => {
    expect(PACKAGE_NAME).toBe("@flux/core");
    expect(createHealthPayload("0.1.0", "abc1234")).toEqual({
      ok: true,
      version: "0.1.0",
      commit: "abc1234",
    });
  });
});

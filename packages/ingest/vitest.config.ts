import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@flux/core": fileURLToPath(new URL("../core/src/index.ts", import.meta.url)),
      "@flux/coingecko": fileURLToPath(new URL("../coingecko/src/index.ts", import.meta.url)),
      "@flux/db": fileURLToPath(new URL("../db/src/index.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
  },
});

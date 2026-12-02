import { PACKAGE_NAME as CORE_PACKAGE_NAME } from "@flux/core";

export const PACKAGE_NAME = "@flux/coingecko" as const;

export function getPackageDependencies(): readonly [string, string] {
  return [PACKAGE_NAME, CORE_PACKAGE_NAME];
}

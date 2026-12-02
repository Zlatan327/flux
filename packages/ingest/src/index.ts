import { PACKAGE_NAME as COINGECKO_PACKAGE_NAME } from "@flux/coingecko";
import { PACKAGE_NAME as CORE_PACKAGE_NAME } from "@flux/core";
import { PACKAGE_NAME as DB_PACKAGE_NAME } from "@flux/db";

export const PACKAGE_NAME = "@flux/ingest" as const;

export function getPackageDependencies(): readonly [string, string, string, string] {
  return [PACKAGE_NAME, CORE_PACKAGE_NAME, COINGECKO_PACKAGE_NAME, DB_PACKAGE_NAME];
}

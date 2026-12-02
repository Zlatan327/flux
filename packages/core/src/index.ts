export const PACKAGE_NAME = "@flux/core" as const;

export interface HealthPayload {
  ok: true;
  version: string;
  commit: string;
}

export function createHealthPayload(version: string, commit: string): HealthPayload {
  return {
    ok: true,
    version,
    commit,
  };
}

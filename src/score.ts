import type { MutantResult, MutantStatus } from "./engine.ts";

export interface Score {
  /** A test failed, or the tests ran into the time limit. */
  detected: number;
  survived: number;
  /** Not valid ABAP, these do not count. */
  invalid: number;
  /** Share of the valid mutants that were detected, 0 to 1. Undefined if there were none. */
  share: number | undefined;
}

export function scoreOf(mutants: readonly MutantResult[]): Score {
  const count = (...statuses: MutantStatus[]) => mutants.filter((mutant) => statuses.includes(mutant.status)).length;
  const detected = count("killed", "timeout");
  const survived = count("survived");
  const valid = detected + survived;
  return { detected, survived, invalid: count("compile error"), share: valid === 0 ? undefined : detected / valid };
}

export function belowThreshold({ share }: Score, threshold: number | undefined): boolean {
  return share !== undefined && threshold !== undefined && share * 100 < threshold;
}

import type { MutantResult, MutantStatus } from "./engine.ts";

export interface Score {
  /** A test failed, or the tests ran into the time limit. */
  detected: number;
  survived: number;
  /** These do not count. */
  untestable: number;
  /** Share of the testable mutants that were detected, 0 to 1. Undefined if there were none. */
  share: number | undefined;
}

export function scoreOf(mutants: readonly MutantResult[]): Score {
  const count = (...statuses: MutantStatus[]) => mutants.filter((mutant) => statuses.includes(mutant.status)).length;
  const detected = count("killed", "timeout");
  const survived = count("survived");
  const testable = detected + survived;
  return { detected, survived, untestable: count("untestable"), share: testable === 0 ? undefined : detected / testable };
}

export function belowThreshold({ share }: Score, threshold: number | undefined): boolean {
  return share !== undefined && threshold !== undefined && share * 100 < threshold;
}

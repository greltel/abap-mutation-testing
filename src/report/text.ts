import type { MutantStatus, MutationReport } from "../engine.ts";

/** Rounded down, so a score below the threshold never looks as if it reached it. */
export function percent(score: number): string {
  // 0.29 * 100 is 28.999999999999996
  return `${Math.floor(Number((score * 100).toFixed(6)))}%`;
}

/** For example "34 mutants: 29 killed, 5 survived". */
export function countText({ mutants }: MutationReport): string {
  const statuses: MutantStatus[] = ["killed", "timeout", "survived", "compile error"];
  const counts = statuses
    .map((status) => ({ status, count: mutants.filter((mutant) => mutant.status === status).length }))
    .filter(({ status, count }) => count > 0 || status === "killed" || status === "survived")
    .map(({ status, count }) => `${count} ${status}`);
  return `${mutants.length} mutant${mutants.length === 1 ? "" : "s"}: ${counts.join(", ")}`;
}

export function belowThreshold({ score }: MutationReport, threshold: number | undefined): boolean {
  return score !== undefined && threshold !== undefined && score * 100 < threshold;
}

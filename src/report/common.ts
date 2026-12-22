import type { MutantResult } from "../engine.ts";
import { belowThreshold, type Score } from "../score.ts";

export const NOTHING_TO_DO = "No mutants: there is no changed ABAP code to mutate, or none that a mutator applies to.";

export const LEGEND = ["🟢 all changes noticed", "🟡 some not noticed", "🔴 none noticed"];

export function icon({ share }: Score): string {
  if (share === undefined) {
    return "⚪";
  }
  return share === 1 ? "🟢" : share === 0 ? "🔴" : "🟡";
}

/** Rounded down, so a score below the threshold never looks as if it reached it. */
export function percent({ share }: Score): string {
  // 0.29 * 100 is 28.999999999999996
  return share === undefined ? "no score" : `${Math.floor(Number((share * 100).toFixed(6)))}%`;
}

/** For example "29 of 34 mutants detected, 5 survived". */
export function countText({ detected, survived, invalid }: Score): string {
  const text = `${detected} of ${detected + survived} mutants detected, ${survived} survived`;
  return invalid === 0 ? text : `${text}, ${invalid} not valid ABAP`;
}

export function thresholdText(score: Score, threshold: number | undefined): string | undefined {
  if (threshold === undefined || score.share === undefined) {
    return undefined;
  }
  return belowThreshold(score, threshold)
    ? `❌ The score is below the threshold of ${threshold}%.`
    : `✅ The score reaches the threshold of ${threshold}%.`;
}

/** One line of code, with every change to it that no test noticed. */
export interface SurvivingLine {
  className: string;
  file: string;
  row: number;
  before: string;
  after: string[];
}

export function survivingLines(mutants: readonly MutantResult[]): SurvivingLine[] {
  const survivors = mutants.filter((mutant) => mutant.status === "survived");
  return [...Map.groupBy(survivors, ({ file, row }) => `${file}:${row}`).values()].map((all) => ({
    className: all[0]!.className,
    file: all[0]!.file,
    row: all[0]!.row,
    before: all[0]!.lineBefore.trim(),
    after: all.map((mutant) => mutant.lineAfter.trim()),
  }));
}

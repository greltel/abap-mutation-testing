import type { MutantResult } from "../engine.ts";
import { belowThreshold, type Score } from "../score.ts";

export const NOTHING_TO_DO = "No mutants: there is no changed ABAP code to mutate, or none that a mutator applies to.";

export const UNSTABLE =
  "⚠️ The unit tests failed when they ran again at the end without any change. They are not stable, so this result can be wrong.";

export const ISSUES = "https://github.com/greltel/abap-mutation-testing/issues";

export const LEGEND = ["🟢 all changes noticed", "🟡 some not noticed", "🔴 none noticed"];

/** A long statement is cut in the report, the row leads to the whole of it. */
const MAXIMUM_CODE = 160;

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
export function countText({ detected, survived, untestable }: Score): string {
  const text = `${detected} of ${detected + survived} mutants detected, ${survived} survived`;
  return untestable === 0 ? text : `${text}, ${untestable} could not be tested`;
}

export function thresholdText(score: Score, threshold: number | undefined): string | undefined {
  if (threshold === undefined || score.share === undefined) {
    return undefined;
  }
  return belowThreshold(score, threshold)
    ? `❌ The score is below the threshold of ${threshold}%.`
    : `✅ The score reaches the threshold of ${threshold}%.`;
}

/** One piece of code, with every change to it that no test noticed. */
export interface SurvivingCode {
  className: string;
  file: string;
  row: number;
  before: string;
  after: string[];
}

export function survivingCode(mutants: readonly MutantResult[]): SurvivingCode[] {
  const survivors = mutants.filter((mutant) => mutant.status === "survived");
  // A statement over several lines is not the same code as its first line
  return [...Map.groupBy(survivors, ({ file, row, before }) => `${file}:${row}:${before}`).values()].map((all) => ({
    className: all[0]!.className,
    file: all[0]!.file,
    row: all[0]!.row,
    before: shorten(all[0]!.before),
    after: all.map((mutant) => shorten(mutant.after)),
  }));
}

/** One line for each mutant that could not be tested, with the reason. */
export function problems(mutants: readonly MutantResult[]): string[] {
  return mutants
    .filter((mutant) => mutant.status === "untestable")
    .map(({ file, row, before, after, problem }) => `${file}:${row} ${shorten(before)} => ${shorten(after)}: ${problem}`);
}

function shorten(code: string): string {
  return code.length > MAXIMUM_CODE ? `${code.slice(0, MAXIMUM_CODE)} ...` : code;
}

import type { MutantResult, MutationReport } from "../engine.ts";
import { comparisonBoundary } from "../mutators/comparison_boundary.ts";
import { REMOVED } from "../mutators/mutator.ts";
import { belowThreshold, type Score } from "../score.ts";

const NOTHING_TO_DO = "Nothing to check: there is no changed ABAP code, or none that this tool can change.";

export const UNSTABLE =
  "⚠️ The unit tests failed when they ran again at the end without any change. They are not stable, so this result can be wrong.";

export const REPOSITORY = "https://github.com/greltel/abap-mutation-testing";

export const LEGEND = ["🟢 all changes noticed", "🟡 some not noticed", "🔴 none noticed"];

/** A long statement is cut in the report, the row leads to the whole of it. */
const MAXIMUM_CODE = 160;

/** With more classes than this the report only tells how many there are. */
const MAXIMUM_NAMES = 10;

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

/** For example "29 of 34 changes noticed, 5 missed". */
export function countText({ detected, survived, untestable }: Score): string {
  const text = `${detected} of ${detected + survived} changes noticed, ${survived} missed`;
  return untestable === 0 ? text : `${text}, ${untestable} could not be tested`;
}

/** For example "1 class" or "3 classes". */
export function amount(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function thresholdText(score: Score, threshold: number | undefined): string | undefined {
  if (threshold === undefined || score.share === undefined) {
    return undefined;
  }
  return belowThreshold(score, threshold)
    ? `❌ The score is below the threshold of ${threshold}%.`
    : `✅ The score reaches the threshold of ${threshold}%.`;
}

/** What the score says nothing about. */
export function scopeTexts(
  { mutants, onlyChanges, leftOut, excluded }: MutationReport,
  format: (name: string) => string = (name) => name,
): string[] {
  const texts: string[] = [];
  if (mutants.length === 0) {
    texts.push(NOTHING_TO_DO);
  } else if (onlyChanges) {
    texts.push("Only changed code was checked, and classes whose tests changed. The score says nothing about the rest.");
  }
  const notChecked = (classes: readonly string[], reason: string) => {
    if (classes.length > 0) {
      const names = classes.slice(0, MAXIMUM_NAMES).map(format).join(", ");
      const more = classes.length > MAXIMUM_NAMES ? ` and ${classes.length - MAXIMUM_NAMES} more` : "";
      texts.push(`${onlyChanges ? "Changed, but not checked" : "Not checked"}, because ${reason}: ${names}${more}`);
    }
  };
  notChecked(leftOut, `left out in ${format("abap_transpile.json")}`);
  notChecked(excluded, `of the setting ${format("exclude")}`);
  return texts;
}

/** One piece of code, with every change to it that no test noticed. */
export interface SurvivingCode {
  className: string;
  file: string;
  row: number;
  before: string;
  /** The code with each change, without a removal. */
  after: string[];
  /** The tests also pass without the whole statement. */
  removed: boolean;
  /** What to look at, if the change says it. */
  hints: string[];
}

export function survivingCode(mutants: readonly MutantResult[]): SurvivingCode[] {
  const survivors = mutants.filter((mutant) => mutant.status === "survived");
  // A statement over several lines is not the same code as its first line
  return [...Map.groupBy(survivors, ({ file, row, before }) => `${file}:${row}:${before}`).values()].map((all) => ({
    className: all[0]!.className,
    file: all[0]!.file,
    row: all[0]!.row,
    before: shorten(all[0]!.before),
    after: all.filter((mutant) => !isRemoval(mutant)).map((mutant) => shorten(mutant.after)),
    removed: all.some(isRemoval),
    hints: [...new Set(all.filter(({ mutator }) => mutator === comparisonBoundary.name).map(boundaryHint))],
  }));
}

/** The number of changes in one place. */
export function countOf({ after, removed }: SurvivingCode): number {
  return after.length + (removed ? 1 : 0);
}

/** The changes as lines for a diff. */
export function changedLines({ after, removed }: SurvivingCode): string[] {
  return [...after, ...(removed ? [REMOVED] : [])];
}

/** One line for each mutant that could not be tested, with the reason. */
export function problems(mutants: readonly MutantResult[]): string[] {
  return mutants
    .filter((mutant) => mutant.status === "untestable")
    .map(({ file, row, before, after, problem }) => `${file}:${row} ${shorten(before)} => ${shorten(after)}: ${problem}`);
}

function isRemoval(mutant: MutantResult): boolean {
  return mutant.after === REMOVED;
}

function boundaryHint({ original, replacement }: MutantResult): string {
  return `${original} and ${replacement} differ only when both sides are equal. Is there a test for that?`;
}

function shorten(code: string): string {
  return code.length > MAXIMUM_CODE ? `${code.slice(0, MAXIMUM_CODE)} ...` : code;
}

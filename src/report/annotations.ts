import type { MutantResult } from "../engine.ts";
import { type SurvivingCode, survivingCode } from "./common.ts";

/** GitHub does not show more warnings than this for one step, and does not say that there are more. */
const MAXIMUM = 10;

/**
 * Lines for the log of GitHub Actions that put a note under each surviving place in "Files changed" of a pull request.
 * Code that the pull request changed itself comes first, then code that is only mutated because its tests changed.
 */
export function annotations(mutants: readonly MutantResult[]): string[] {
  const changed = survivingCode(mutants.filter((mutant) => mutant.changed));
  const others = survivingCode(mutants.filter((mutant) => !mutant.changed));
  const places = [...changed, ...others];
  if (places.length === 0) {
    return [];
  }
  const isMore = places.length > MAXIMUM;
  const count = isMore ? `${MAXIMUM} of ${places.length}, all are on the summary page` : `${places.length}`;
  const notes = places.slice(0, MAXIMUM).map((place, index) => warning(place, isMore && index === MAXIMUM - 1));
  // The notes would repeat the report in the log, so they are in a closed group
  return [`::group::Notes in the pull request: ${count}`, ...notes, "::endgroup::"];
}

/** Says "this line becomes" and not "this change", because the reader looks at a change of their own. */
function warning({ file, row, after, removed, hints }: SurvivingCode, isLastOfMore: boolean): string {
  const text: string[] = [];
  if (after.length > 0) {
    text.push(`All unit tests still pass if this line becomes${after.length === 1 ? "" : " one of these"}:`, ...after);
  }
  if (removed) {
    text.push(after.length > 0 ? "They also pass without this statement." : "All unit tests still pass without this statement.");
  }
  text.push("If that would be a bug, a test is missing.", ...hints);
  if (isLastOfMore) {
    text.push("More places are on the summary page of the run.");
  }
  return `::warning file=${property(file)},line=${row},title=ABAP mutation testing::${data(text.join("\n"))}`;
}

function data(text: string): string {
  return text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

function property(text: string): string {
  return data(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
}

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
  const count = places.length > MAXIMUM ? `${MAXIMUM} of ${places.length}, all are on the summary page` : `${places.length}`;
  // The notes would repeat the report in the log, so they are in a closed group
  return [`::group::Notes in the pull request: ${count}`, ...places.slice(0, MAXIMUM).map(warning), "::endgroup::"];
}

function warning({ file, row, before, after }: SurvivingCode): string {
  const text =
    after.length === 1
      ? ["No test noticed this change:", `- ${before}`, `+ ${after[0]}`]
      : [`No test noticed these ${after.length} changes, one at a time:`, `- ${before}`, ...after.map((code) => `+ ${code}`)];
  return `::warning file=${property(file)},line=${row},title=ABAP mutation testing::${data(text.join("\n"))}`;
}

function data(text: string): string {
  return text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

function property(text: string): string {
  return data(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
}

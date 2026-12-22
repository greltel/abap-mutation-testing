import type { Baseline, MutantResult, MutationReport } from "../engine.ts";
import { scoreOf } from "../score.ts";
import {
  amount,
  changedLines,
  countText,
  icon,
  LEGEND,
  percent,
  problems,
  REPOSITORY,
  scopeTexts,
  survivingCode,
  thresholdText,
  UNSTABLE,
} from "./common.ts";

const QUIET_MILLISECONDS = 30_000;

export function baselineText({ tests, milliseconds, mutantsPerClass }: Baseline): string {
  const mutants = [...mutantsPerClass.values()].reduce((sum, count) => sum + count, 0);
  const seconds = (milliseconds / 1000).toFixed(1);
  const changes = `${amount(mutants, "small change", "small changes")} in ${amount(mutantsPerClass.size, "class", "classes")}`;
  return `${amount(tests, "unit test passes", "unit tests pass")} in ${seconds} s. Now with ${changes}, one at a time:`;
}

/** Tells what to print while the mutants are tested: a line for each finished class, and a sign of life in between. */
export class Progress {
  private readonly mutantsPerClass: ReadonlyMap<string, number>;
  private readonly total: number;
  private readonly width: number;
  private readonly now: () => number;
  private readonly tested: MutantResult[] = [];
  private lastText: number;

  constructor({ mutantsPerClass }: Baseline, now: () => number = Date.now) {
    this.mutantsPerClass = mutantsPerClass;
    this.total = [...mutantsPerClass.values()].reduce((sum, count) => sum + count, 0);
    this.width = Math.max(...[...mutantsPerClass.keys()].map((name) => name.length));
    this.now = now;
    this.lastText = now();
  }

  add(mutant: MutantResult): string | undefined {
    this.tested.push(mutant);
    const ofClass = this.tested.filter(({ className }) => className === mutant.className);
    let text: string | undefined;
    if (ofClass.length === this.mutantsPerClass.get(mutant.className)) {
      const score = scoreOf(ofClass);
      text = `${icon(score)} ${mutant.className.padEnd(this.width)}  ${percent(score).padStart(4)}  ${countText(score)}`;
    } else if (this.now() - this.lastText >= QUIET_MILLISECONDS) {
      text = `   ${this.tested.length} of ${this.total} changes tested`;
    }
    if (text !== undefined) {
      this.lastText = this.now();
    }
    return text;
  }
}

/** GitHub hides empty lines in the log of an Action, so the text must be readable without them. */
export function consoleReport(report: MutationReport, threshold: number | undefined): string {
  const { mutants, stable } = report;
  if (mutants.length === 0) {
    return `⚪ ${scopeTexts(report).join("\n")}`;
  }
  const lines: string[] = [];
  const surviving = survivingCode(mutants);
  if (surviving.length > 0) {
    lines.push("", "--- Changes that no test noticed");
    for (const code of surviving) {
      lines.push(`${code.file}:${code.row}`, `    - ${code.before}`, ...changedLines(code).map((line) => `    + ${line}`));
    }
  }
  const untestable = problems(mutants);
  if (untestable.length > 0) {
    lines.push("", `--- Could not be tested, please report it: ${REPOSITORY}/issues`, ...untestable);
  }
  const score = scoreOf(mutants);
  lines.push("", "--- Result", `${icon(score)} ${percent(score)}: ${countText(score)}`);
  const verdict = thresholdText(score, threshold);
  if (verdict !== undefined) {
    lines.push(verdict);
  }
  if (!stable) {
    lines.push(UNSTABLE);
  }
  lines.push(...scopeTexts(report), "", LEGEND.join("   "));
  return lines.join("\n");
}

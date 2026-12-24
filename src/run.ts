import fs from "node:fs";
import { changesSince } from "./diff.ts";
import { runMutationTesting } from "./engine.ts";
import { UserError } from "./errors.ts";
import { annotations } from "./report/annotations.ts";
import { baselineText, consoleReport, Progress } from "./report/console.ts";
import { markdownProblem, markdownSummary } from "./report/summary.ts";
import { belowThreshold, scoreOf } from "./score.ts";

export interface RunOptions {
  projectFolder: string;
  configFile?: string | undefined;
  /** Mutate only what changed since this commit. */
  baseCommit?: string | undefined;
  /** Names of classes that are not mutated, * stands for any characters. */
  exclude?: readonly string[] | undefined;
  /** 0 to 100 */
  threshold?: number | undefined;
}

/** What a run in GitHub Actions shows outside of its log. */
export interface GitHubPages {
  /** The report is appended to this file, as Markdown. */
  summaryFile: string;
  /** Put the survivors into the pull request, next to the code. */
  annotate: boolean;
  /** The address of a line of code, if there is one. */
  linkTo: (file: string, row: number) => string | undefined;
}

export const EXIT_OK = 0;
export const EXIT_BELOW_THRESHOLD = 1;
export const EXIT_ERROR = 2;

/** Runs mutation testing, reports it and returns the exit code. The callback may throw a UserError. */
export async function run(readOptions: () => RunOptions, pages?: GitHubPages): Promise<number> {
  try {
    const { projectFolder, configFile, baseCommit, exclude, threshold } = readOptions();
    let progress: Progress | undefined;
    const report = await runMutationTesting(projectFolder, {
      configFile,
      changes: baseCommit === undefined ? undefined : changesSince(projectFolder, baseCommit),
      exclude,
      onBaseline: (baseline) => {
        console.log(baselineText(baseline));
        progress = new Progress(baseline);
      },
      onMutant: (mutant) => {
        const text = progress?.add(mutant);
        if (text !== undefined) {
          console.log(text);
        }
      },
    });
    console.log(consoleReport(report, threshold));
    if (pages !== undefined) {
      fs.appendFileSync(pages.summaryFile, markdownSummary(report, threshold, pages.linkTo));
      if (pages.annotate) {
        annotations(report.mutants).forEach((line) => console.log(line));
      }
    }
    return belowThreshold(scoreOf(report.mutants), threshold) ? EXIT_BELOW_THRESHOLD : EXIT_OK;
  } catch (error) {
    const message = error instanceof UserError ? error.message : String((error as Error).stack ?? error);
    console.error(message);
    if (pages !== undefined) {
      fs.appendFileSync(pages.summaryFile, markdownProblem(message));
    }
    return EXIT_ERROR;
  }
}

export function parseThreshold(value: string): number {
  const threshold = Number(value);
  if (value.trim() === "" || !(threshold >= 0 && threshold <= 100)) {
    throw new UserError(`The threshold must be a number from 0 to 100, not "${value}"`);
  }
  return threshold;
}

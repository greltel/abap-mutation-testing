import fs from "node:fs";
import { changesSince } from "./diff.ts";
import { runMutationTesting } from "./engine.ts";
import { UserError } from "./errors.ts";
import { consoleReport, PROGRESS } from "./report/console.ts";
import { markdownSummary } from "./report/summary.ts";
import { belowThreshold } from "./report/text.ts";

export interface RunOptions {
  projectFolder: string;
  configFile?: string | undefined;
  /** Mutate only what changed since this commit. */
  baseCommit?: string | undefined;
  /** 0 to 100 */
  threshold?: number | undefined;
  /** Append the report as Markdown to this file. */
  summaryFile?: string | undefined;
}

export const EXIT_OK = 0;
export const EXIT_BELOW_THRESHOLD = 1;
export const EXIT_ERROR = 2;

/** Runs mutation testing, reports it and returns the exit code. The callback may throw a UserError. */
export async function run(readOptions: () => RunOptions): Promise<number> {
  try {
    const { projectFolder, configFile, baseCommit, threshold, summaryFile } = readOptions();
    const report = await runMutationTesting(projectFolder, {
      configFile,
      changes: baseCommit === undefined ? undefined : changesSince(projectFolder, baseCommit),
      onBaseline: (tests, milliseconds, mutants) =>
        console.log(`${tests} tests pass in ${(milliseconds / 1000).toFixed(1)} s, now with ${mutants} mutants:`),
      onMutant: (status) => process.stdout.write(PROGRESS[status]),
    });
    console.log(`\n\n${consoleReport(report, threshold)}`.replace(/^\n+(?=No mutants)/, ""));
    if (summaryFile !== undefined) {
      fs.appendFileSync(summaryFile, markdownSummary(report, threshold));
    }
    return belowThreshold(report, threshold) ? EXIT_BELOW_THRESHOLD : EXIT_OK;
  } catch (error) {
    console.error(error instanceof UserError ? error.message : error);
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

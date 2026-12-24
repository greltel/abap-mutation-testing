#!/usr/bin/env node
import { parseArgs } from "node:util";
import { mergeBase } from "./diff.ts";
import { UserError } from "./errors.ts";
import { parseThreshold, run, type RunOptions } from "./run.ts";

const HELP = `Usage: abap-mutation [folder] [options]

Changes the ABAP code in small ways and reports which changes the unit tests do not notice.
The folder is the root of a repository whose ABAP Unit tests run off-stack, by default the current one.

Options:
  --threshold <n>   Exit with code 1 if the score is below n percent
  --since <ref>     Check only lines changed since this branch, tag or commit
  --exclude <name>  Do not check this class, for example '*_demo'. Can be repeated
  --config <file>   Configuration of abap_transpile, by default abap_transpile.json
  --help            Show this text

Exit code: 0 done, 1 below the threshold, 2 could not run
`;

function readArguments(args: string[]): RunOptions {
  const { values, positionals } = parse(args);
  if (positionals.length > 1) {
    throw new UserError(`Only one folder is possible, not ${positionals.join(", ")}`);
  }
  const projectFolder = positionals[0] ?? ".";
  return {
    projectFolder,
    configFile: values.config,
    baseCommit: values.since === undefined ? undefined : mergeBase(projectFolder, values.since),
    exclude: values.exclude,
    threshold: values.threshold === undefined ? undefined : parseThreshold(values.threshold),
  };
}

function parse(args: string[]) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: {
        threshold: { type: "string" },
        since: { type: "string" },
        exclude: { type: "string", multiple: true },
        config: { type: "string" },
      },
    });
  } catch (error) {
    throw new UserError(`${(error as Error).message}\n\n${HELP}`);
  }
}

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log(HELP);
} else {
  process.exitCode = await run(() => readArguments(args));
}

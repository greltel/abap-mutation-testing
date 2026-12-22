import { mergeBase, pullRequestBase } from "./diff.ts";
import { parseThreshold, run, type RunOptions, type SummaryPage } from "./run.ts";

/** Entry point of the GitHub Action, see action.yml. An input that is not set arrives as an empty string. */
function readEnvironment(env: NodeJS.ProcessEnv): RunOptions {
  return {
    projectFolder: ".",
    configFile: env.INPUT_CONFIG || undefined,
    baseCommit: baseCommit(env),
    threshold: env.INPUT_THRESHOLD ? parseThreshold(env.INPUT_THRESHOLD) : undefined,
  };
}

/** A pull request is compared with its target branch, any other event mutates everything. */
function baseCommit(env: NodeJS.ProcessEnv): string | undefined {
  if (env.INPUT_SINCE) {
    return mergeBase(".", env.INPUT_SINCE);
  }
  return env.GITHUB_BASE_REF ? pullRequestBase(".", env.GITHUB_BASE_REF, env.GITHUB_SHA) : undefined;
}

function summaryPage(env: NodeJS.ProcessEnv): SummaryPage | undefined {
  if (!env.GITHUB_STEP_SUMMARY) {
    return undefined;
  }
  const commit = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/blob/${env.GITHUB_SHA}`;
  return {
    file: env.GITHUB_STEP_SUMMARY,
    linkTo: (file, row) => `${commit}/${file.split("/").map(encodeURIComponent).join("/")}#L${row}`,
  };
}

process.exitCode = await run(() => readEnvironment(process.env), summaryPage(process.env));

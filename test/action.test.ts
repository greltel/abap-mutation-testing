import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { commitAll, copyOfFixture, DEMO_CLASS, git, temporaryFolder, writeFiles } from "./helpers.ts";

const ACTION = path.resolve(import.meta.dirname, "..", "src", "action.ts");
const CLASS_FILE = "src/zcl_discount.clas.abap";

/** Runs the entry point of the Action the way GitHub does. An input that is not set is an empty string. */
function action(t: TestContext, folder: string, env: Record<string, string>) {
  const summaryFile = path.join(temporaryFolder(t), "summary.md");
  const { PATH, HOME, SystemRoot } = process.env;
  const { status, stdout, stderr } = spawnSync(process.execPath, [ACTION], {
    cwd: folder,
    encoding: "utf8",
    env: {
      ...{ PATH, HOME, SystemRoot },
      ...{ INPUT_CONFIG: "", INPUT_EXCLUDE: "", INPUT_SINCE: "", INPUT_THRESHOLD: "" },
      ...{ GITHUB_BASE_REF: "", GITHUB_STEP_SUMMARY: summaryFile },
      ...{ GITHUB_SERVER_URL: "https://github.com", GITHUB_REPOSITORY: "me/repo", GITHUB_SHA: "abc" },
      ...env,
    },
  });
  return { status, output: stdout + stderr, summary: fs.existsSync(summaryFile) ? fs.readFileSync(summaryFile, "utf8") : "" };
}

/**
 * A checkout of a pull request that changes the given text, with only one commit as actions/checkout leaves it.
 * More files can be in the repository, the pull request does not change them.
 */
function pullRequest(t: TestContext, before: string, after: string, files: Record<string, string> = {}) {
  const server = copyOfFixture(t, "discount-gap");
  writeFiles(server, files);
  const file = path.join(server, CLASS_FILE);
  const source = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, source.replace(after, before));
  git(server, "init", "--quiet");
  commitAll(server, "main");
  git(server, "switch", "--quiet", "--create", "feature");
  fs.writeFileSync(file, source);
  commitAll(server, "feature");
  git(server, "switch", "--quiet", "--detach", "main");
  git(server, "merge", "--quiet", "--no-ff", "--message", "merge", "feature");
  const merge = git(server, "rev-parse", "HEAD");

  const folder = temporaryFolder(t);
  git(folder, "init", "--quiet");
  git(folder, "remote", "add", "origin", `file://${server}`);
  git(folder, "fetch", "--quiet", "--depth=1", "origin", merge);
  git(folder, "checkout", "--quiet", "--detach", "FETCH_HEAD");
  return { folder, env: { GITHUB_BASE_REF: "main", GITHUB_SHA: merge } };
}

test("a pull request mutates only its changed lines, and survivors alone do not fail it", (t) => {
  const { folder, env } = pullRequest(t, "amount >= 200.", "amount >= 100.");
  const result = action(t, folder, env);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /1 of 2 changes noticed, 1 missed/);
  assert.match(result.summary, /^## 🟡 Mutation score: 50%\n/);
  const address = `https://github.com/me/repo/blob/${env.GITHUB_SHA}/${CLASS_FILE}#L22`;
  assert.ok(result.summary.includes(`[\`${CLASS_FILE}:22\`](${address})`), result.summary);
  assert.ok(result.output.includes(`\n::warning file=${CLASS_FILE},line=22,title=ABAP mutation testing::`), result.output);
  assert.match(result.summary, /Only changed code was checked/);
  assert.match(result.summary, /- ELSEIF amount >= 100\.\n\+ ELSEIF amount > 100\./);
});

test("a pull request fails below the threshold", (t) => {
  const { folder, env } = pullRequest(t, "amount >= 200.", "amount >= 100.");
  const result = action(t, folder, { ...env, INPUT_THRESHOLD: "80" });
  assert.equal(result.status, 1, result.output);
  assert.match(result.summary, /below the threshold of 80%/);
});

test("a pull request without a mutant succeeds", (t) => {
  const { folder, env } = pullRequest(t, "Order rebate", "Order discount");
  const result = action(t, folder, { ...env, INPUT_THRESHOLD: "100" });
  assert.equal(result.status, 0, result.output);
  assert.match(result.summary, /no changed ABAP code/);
});

test("a pull request that does not change an excluded class works as before", (t) => {
  const { folder, env } = pullRequest(t, "amount >= 200.", "amount >= 100.", DEMO_CLASS);
  // As GitHub passes on a block with | in the workflow file
  const result = action(t, folder, { ...env, INPUT_EXCLUDE: "*_demo\n" });
  assert.equal(result.status, 0, result.output);
  assert.match(result.summary, /^## 🟢 Mutation score: 100%\n[^]*noticed 2 and missed 0/);
  assert.doesNotMatch(result.output + result.summary, /exclude/);
});

test("a pull request that changes only an excluded class has nothing to check", (t) => {
  const { folder, env } = pullRequest(t, "amount >= 200.", "amount >= 100.");
  const result = action(t, folder, { ...env, INPUT_EXCLUDE: "zcl_discount", INPUT_THRESHOLD: "100" });
  assert.equal(result.status, 0, result.output);
  assert.match(result.summary, /no changed ABAP code[^\n]*\n\nChanged, but not checked, because of the setting `exclude`: `zcl_discount`\n/);
});

test("any other event mutates everything, since limits it", (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  git(folder, "init", "--quiet");
  commitAll(folder, "first");
  assert.doesNotMatch(action(t, folder, {}).output, /::warning|Only changed code/);
  assert.match(action(t, folder, {}).summary, /noticed 5 and missed 1/);
  assert.match(action(t, folder, { INPUT_SINCE: "main" }).summary, /no changed ABAP code/);
});

test("a problem stops the step with a message", (t) => {
  const result = action(t, temporaryFolder(t), { INPUT_CONFIG: "missing.json" });
  assert.equal(result.status, 2);
  assert.match(result.output, /missing\.json not found/);
  assert.match(result.summary, /^## 🔴 Mutation testing could not run\n[^]*missing\.json not found/);
});

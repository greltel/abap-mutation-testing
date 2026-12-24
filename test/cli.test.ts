import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { commitAll, copyOfFixture, DEMO_CLASS, git, temporaryFolder, writeFiles } from "./helpers.ts";

const CLI = path.resolve(import.meta.dirname, "..", "src", "cli.ts");

function cli(...args: string[]) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
  return { status, stdout, stderr };
}

test("the exit code tells whether the threshold is reached", (t) => {
  const folder = copyOfFixture(t, "discount-gap");

  const reached = cli(folder, "--threshold", "83");
  assert.equal(reached.status, 0);
  assert.equal(reached.stderr, "");
  assert.equal(
    reached.stdout.replace(/in \d+\.\d s/, "in 0.5 s"),
    [
      "3 unit tests pass in 0.5 s. Now with 6 small changes in 1 class, one at a time:",
      "🟡 zcl_discount   83%  5 of 6 changes noticed, 1 missed",
      "",
      "--- Changes that no test noticed",
      "src/zcl_discount.clas.abap:22",
      "    - ELSEIF amount >= 100.",
      "    + ELSEIF amount > 100.",
      "",
      "--- Result",
      "🟡 83%: 5 of 6 changes noticed, 1 missed",
      "✅ The score reaches the threshold of 83%.",
      "",
      "🟢 all changes noticed   🟡 some not noticed   🔴 none noticed",
      "",
    ].join("\n"),
  );

  const missed = cli(folder, "--threshold", "84");
  assert.equal(missed.status, 1);
  assert.match(missed.stdout, /❌ The score is below the threshold of 84%/);
});

test("--since without changes has nothing to do", (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  git(folder, "init", "--quiet");
  commitAll(folder, "first");
  const result = cli(folder, "--since", "main", "--threshold", "100");
  assert.match(result.stdout, /^⚪ Nothing to check: there is no changed ABAP code[^\n]*\n$/);
  assert.equal(result.status, 0);
});

test("--config chooses another configuration", (t) => {
  assert.match(cli(temporaryFolder(t), "--config", "test/other.json").stderr, /other\.json not found/);
});

test("--exclude can be repeated, and excluding every class is not a problem", (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  writeFiles(folder, DEMO_CLASS);
  const result = cli(folder, "--exclude", "*_demo", "--exclude", "zcl_discount", "--threshold", "100");
  assert.equal(result.stderr, "");
  assert.match(
    result.stdout,
    /^⚪ Nothing to check: [^\n]*\nNot checked, because of the setting exclude: zcl_discount, zcl_discount_demo\n$/,
  );
  assert.equal(result.status, 0);
});

test("--exclude without a matching class is a problem", (t) => {
  const result = cli(copyOfFixture(t, "discount-gap"), "--exclude", "zcl_discount", "--exclude", "*_dmeo");
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^exclude: no class of the project matches "\*_dmeo"\.\n[^\n]*\n$/);
});

test("problems give a readable message and exit code 2", (t) => {
  const folder = temporaryFolder(t);
  const problems: [args: string[], message: RegExp][] = [
    [[folder], /^.*abap_transpile\.json not found\.\n[^\n]*\n$/],
    [[folder, "--threshold", "high"], /^The threshold must be a number from 0 to 100, not "high"\n$/],
    [[folder, "--threshold", "101"], /not "101"\n$/],
    [[folder, "--speed"], /'--speed'[^]*Usage: abap-mutation/],
    [[folder, "other"], /^Only one folder is possible/],
  ];
  for (const [args, message] of problems) {
    const result = cli(...args);
    assert.equal(result.status, 2, args.join(" "));
    assert.match(result.stderr, message);
  }
});

test("--help explains the options", () => {
  const result = cli("--help");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /--threshold[^]*--since[^]*--exclude[^]*--config/);
});

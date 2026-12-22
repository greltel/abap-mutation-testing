import assert from "node:assert/strict";
import { test } from "node:test";
import type { MutantResult } from "../src/engine.ts";
import { annotations } from "../src/report/annotations.ts";
import { icon, percent } from "../src/report/common.ts";
import { baselineText, consoleReport, Progress } from "../src/report/console.ts";
import { markdownProblem, markdownSummary } from "../src/report/summary.ts";
import { mutant } from "./helpers.ts";

const share = (value: number | undefined) => ({ detected: 0, survived: 0, untestable: 0, share: value });
const noLink = () => undefined;

/** zcl_a: one of two detected, with two survivors on one line. zcl_long_name: all detected. */
const MUTANTS: MutantResult[] = [
  mutant({ className: "zcl_a", status: "killed", row: 1 }),
  mutant({ className: "zcl_a", status: "timeout", row: 2 }),
  mutant({ className: "zcl_a", status: "survived", row: 7, after: "IF a >= b." }),
  mutant({ className: "zcl_a", status: "survived", row: 7, after: "IF a <= b." }),
  mutant({ className: "zcl_long_name", status: "killed" }),
  mutant({ className: "zcl_long_name", status: "untestable", problem: "Not valid ABAP: x" }),
];

test("a percentage is rounded down, but not because of a rounding error", () => {
  assert.equal(percent(share(0.849999)), "84%");
  assert.equal(percent(share(0.29)), "29%");
  assert.equal(percent(share(1)), "100%");
  assert.equal(percent(share(undefined)), "no score");
});

test("the color shows whether all, some or no changes were noticed", () => {
  assert.deepEqual([1, 0.999, 0.001, 0, undefined].map((value) => icon(share(value))), ["🟢", "🟡", "🟡", "🔴", "⚪"]);
});

test("the start tells how much there is to do", () => {
  const text = baselineText({ tests: 43, milliseconds: 1349, mutantsPerClass: new Map([["zcl_a", 30], ["zcl_b", 4]]) });
  assert.equal(text, "43 tests pass in 1.3 s. Now with 34 mutants in 2 classes:");
});

test("progress is a line for each finished class", () => {
  const mutantsPerClass = new Map([["zcl_a", 4], ["zcl_long_name", 2]]);
  const progress = new Progress({ tests: 1, milliseconds: 1, mutantsPerClass }, () => 0);
  // Several workers finish them in any order
  const order = [0, 4, 1, 5, 2, 3];
  assert.deepEqual(order.map((index) => progress.add(MUTANTS[index]!)), [
    undefined,
    undefined,
    undefined,
    "🟢 zcl_long_name  100%  1 of 1 mutants detected, 0 survived, 1 could not be tested",
    undefined,
    "🟡 zcl_a           50%  2 of 4 mutants detected, 2 survived",
  ]);
});

test("a class that takes long gives a sign of life every half minute", () => {
  let now = 0;
  const progress = new Progress({ tests: 1, milliseconds: 1, mutantsPerClass: new Map([["zcl_a", 100]]) }, () => now);
  const texts = [20_000, 31_000, 50_000, 62_000].map((time) => {
    now = time;
    return progress.add(MUTANTS[0]!);
  });
  assert.deepEqual(texts, [undefined, "   2 of 100 mutants tested", undefined, "   4 of 100 mutants tested"]);
});

test("the console report shows the survivors by line, and the result", () => {
  assert.equal(
    consoleReport({ tests: 3, mutants: MUTANTS, stable: true }, 80),
    [
      "",
      "--- Changes that no test noticed",
      "src/zcl_a.clas.abap:7",
      "    - IF a > b.",
      "    + IF a >= b.",
      "    + IF a <= b.",
      "",
      "--- Could not be tested, please report it: https://github.com/greltel/abap-mutation-testing/issues",
      "src/zcl_long_name.clas.abap:1 IF a > b. => IF a >= b.: Not valid ABAP: x",
      "",
      "--- Result",
      "🟡 60%: 3 of 5 mutants detected, 2 survived, 1 could not be tested",
      "❌ The score is below the threshold of 80%.",
      "",
      "🟢 all changes noticed   🟡 some not noticed   🔴 none noticed",
    ].join("\n"),
  );
  assert.doesNotMatch(consoleReport({ tests: 3, mutants: [MUTANTS[0]!], stable: true }, undefined), /no test noticed|threshold/);
  assert.match(consoleReport({ tests: 0, mutants: [], stable: true }, 80), /^⚪ No mutants/);
});

test("the summary page has a table with the weakest class first, and links to the code", () => {
  const summary = markdownSummary({ tests: 3, mutants: MUTANTS.toReversed(), stable: true }, 60, (file, row) => `https://host/${file}#L${row}`);
  assert.equal(
    summary,
    [
      "## 🟡 Mutation testing: 60%",
      "",
      "**3 of 5 mutants detected, 2 survived, 1 could not be tested**, with 3 unit tests.",
      "",
      "**✅ The score reaches the threshold of 60%.**",
      "",
      "| | Class | Score | Detected | Survived |",
      "| --- | --- | --- | --- | --- |",
      "| 🟡 | `zcl_a` | 50% | 2/4 | 2 |",
      "| 🟢 | `zcl_long_name` | 100% | 1/1 |  |",
      "",
      "🟢 all changes noticed &nbsp; 🟡 some not noticed &nbsp; 🔴 none noticed",
      "",
      "### Changes that no test noticed",
      "",
      "Every `+` line is one change. All unit tests still passed with it.",
      "",
      "<details open><summary><code>zcl_a</code>: 2 survived</summary>",
      "",
      "[`src/zcl_a.clas.abap:7`](https://host/src/zcl_a.clas.abap#L7)",
      "",
      "````diff",
      "- IF a > b.",
      "+ IF a <= b.",
      "+ IF a >= b.",
      "````",
      "",
      "</details>",
      "",
      "<details><summary>1 could not be tested</summary>",
      "",
      "Please [report it](https://github.com/greltel/abap-mutation-testing/issues).",
      "",
      "````text",
      "src/zcl_long_name.clas.abap:1 IF a > b. => IF a >= b.: Not valid ABAP: x",
      "````",
      "",
      "</details>",
      "",
    ].join("\n"),
  );
});

test("unstable unit tests are pointed out next to the result", () => {
  const report = { tests: 3, mutants: [MUTANTS[0]!], stable: false };
  assert.match(consoleReport(report, undefined), /--- Result\n🟢 100%[^\n]*\n⚠️ The unit tests failed when they ran again/);
  assert.match(markdownSummary(report, undefined, noLink), /with 3 unit tests\.\n\n\*\*⚠️ The unit tests failed when they ran again/);
});

test("a long statement is cut, and is not mixed up with a change to its first line", () => {
  const statement = `result = VALUE #( ${"a = 1 ".repeat(40)}).`;
  const mutants = [
    mutant({ status: "survived", row: 7, before: "result = VALUE #( a = 1", after: "result = VALUE #( a = 2" }),
    mutant({ status: "survived", row: 7, before: statement, after: "(statement removed)" }),
  ];
  const lines = consoleReport({ tests: 1, mutants, stable: true }, undefined).split("\n");
  assert.deepEqual(lines.slice(2, 8), [
    "src/zcl_a.clas.abap:7",
    "    - result = VALUE #( a = 1",
    "    + result = VALUE #( a = 2",
    "src/zcl_a.clas.abap:7",
    `    - ${statement.slice(0, 160)} ...`,
    "    + (statement removed)",
  ]);
});

test("many survivors are folded on the summary page", () => {
  const mutants = Array.from({ length: 11 }, (_, index) => mutant({ status: "survived", row: index + 1 }));
  assert.match(markdownSummary({ tests: 1, mutants, stable: true }, undefined, noLink), /<details><summary>/);
  assert.match(markdownSummary({ tests: 1, mutants: mutants.slice(1), stable: true }, undefined, noLink), /<details open><summary>/);
});

test("the summary page also explains when there was nothing to do, or a problem", () => {
  assert.match(markdownSummary({ tests: 0, mutants: [], stable: true }, 80, noLink), /^## ⚪ Mutation testing\n\nNo mutants/);
  assert.match(markdownProblem("a\nb"), /^## 🔴 Mutation testing could not run\n\n````text\na\nb\n````\n$/);
});

test("a pull request gets a note for each surviving place", () => {
  assert.deepEqual(annotations(MUTANTS), [
    "::group::Notes in the pull request: 1",
    "::warning file=src/zcl_a.clas.abap,line=7,title=ABAP mutation testing::" +
      "No test noticed these 2 changes, one at a time:%0A- IF a > b.%0A+ IF a >= b.%0A+ IF a <= b.",
    "::endgroup::",
  ]);
  assert.deepEqual(annotations([mutant({ status: "killed" })]), []);
});

test("special characters do not break a note", () => {
  const [, note] = annotations([
    mutant({ status: "survived", file: "a,b:c.abap", before: "x = `50%`.", after: "(statement removed)" }),
  ]);
  assert.equal(
    note,
    "::warning file=a%2Cb%3Ac.abap,line=1,title=ABAP mutation testing::" +
      "No test noticed this change:%0A- x = `50%25`.%0A+ (statement removed)",
  );
});

test("GitHub shows ten notes, so the code that the pull request changed comes first", () => {
  const mutants = Array.from({ length: 12 }, (_, index) => mutant({ status: "survived", row: index + 1, changed: index === 11 }));
  const lines = annotations(mutants);
  assert.equal(lines[0], "::group::Notes in the pull request: 10 of 12, all are on the summary page");
  assert.deepEqual(lines.slice(1, -1).map((line) => /line=(\d+)/.exec(line)?.[1]), ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
});

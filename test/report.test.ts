import assert from "node:assert/strict";
import { test } from "node:test";
import type { MutantResult } from "../src/engine.ts";
import { annotations } from "../src/report/annotations.ts";
import { icon, percent } from "../src/report/common.ts";
import { baselineText, consoleReport, Progress } from "../src/report/console.ts";
import { markdownProblem, markdownSummary } from "../src/report/summary.ts";
import { mutant, report } from "./helpers.ts";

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
  const baseline = { tests: 43, milliseconds: 1349, mutantsPerClass: new Map([["zcl_a", 30], ["zcl_b", 4]]) };
  assert.equal(baselineText(baseline), "43 unit tests pass in 1.3 s. Now with 34 small changes in 2 classes, one at a time:");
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
    "🟢 zcl_long_name  100%  1 of 1 changes noticed, 0 missed, 1 could not be tested",
    undefined,
    "🟡 zcl_a           50%  2 of 4 changes noticed, 2 missed",
  ]);
});

test("a class that takes long gives a sign of life every half minute", () => {
  let now = 0;
  const progress = new Progress({ tests: 1, milliseconds: 1, mutantsPerClass: new Map([["zcl_a", 100]]) }, () => now);
  const texts = [20_000, 31_000, 50_000, 62_000].map((time) => {
    now = time;
    return progress.add(MUTANTS[0]!);
  });
  assert.deepEqual(texts, [undefined, "   2 of 100 changes tested", undefined, "   4 of 100 changes tested"]);
});

test("the console report shows the missed changes by line, and the result", () => {
  assert.equal(
    consoleReport(report(MUTANTS), 80),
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
      "🟡 60%: 3 of 5 changes noticed, 2 missed, 1 could not be tested",
      "❌ The score is below the threshold of 80%.",
      "",
      "🟢 all changes noticed   🟡 some not noticed   🔴 none noticed",
    ].join("\n"),
  );
  assert.doesNotMatch(consoleReport(report([MUTANTS[0]!]), undefined), /no test noticed|threshold/);
  assert.match(consoleReport(report([]), 80), /^⚪ Nothing to check/);
});

test("the summary page explains what was done, then what to do, then the places", () => {
  const summary = markdownSummary(report(MUTANTS.toReversed()), 60, (file, row) => `https://host/${file}#L${row}`);
  assert.equal(
    summary,
    [
      "## 🟡 Mutation score: 60%",
      "",
      "This tool made 6 small changes to your ABAP code, one at a time, and ran your 3 unit tests after each. " +
        "**The tests noticed 3 and missed 2.** 1 could not be tested. " +
        "[How it works](https://github.com/greltel/abap-mutation-testing#readme)",
      "",
      "**✅ The score reaches the threshold of 60%.**",
      "",
      "| Result | Class | Score | Missed |",
      "| --- | --- | --- | --- |",
      "| 🟡 | `zcl_a` | 50% | 2 of 4 |",
      "| 🟢 | `zcl_long_name` | 100% | 0 of 1 |",
      "",
      "🟢 all changes noticed &nbsp; 🟡 some not noticed &nbsp; 🔴 none noticed",
      "",
      "### Changes that no test noticed",
      "",
      "Each `+` line replaced the `-` line on its own, and all unit tests still passed. **Would that be a bug?** " +
        "Then add a test that fails with it. If the result stays the same, ignore it.",
      "",
      "<details open><summary><code>zcl_a</code>: 2 missed</summary>",
      "",
      "[`src/zcl_a.clas.abap:7`](https://host/src/zcl_a.clas.abap#L7)",
      "",
      "````diff",
      "- IF a > b.",
      "+ IF a <= b.",
      "+ IF a >= b.",
      "````",
      "",
      "`>` and `>=` differ only when both sides are equal. Is there a test for that?",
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

test("classes that nobody wrote tests for are apart from the others, at the end", () => {
  const missed = (className: string) => mutant({ className, status: "survived" });
  const mutants = [
    ...[missed("zcl_demo_1"), missed("zcl_demo_1"), missed("zcl_demo_2")],
    ...[missed("zcl_gap"), mutant({ className: "zcl_gap", status: "killed" })],
    // Tested by the test class of another class
    ...[missed("zcx_error"), mutant({ className: "zcx_error", status: "killed" })],
    missed("zcl_weak_tests"),
  ];
  const withoutTestClass = ["zcl_demo_1", "zcl_demo_2", "zcx_error"];
  const summary = markdownSummary(report(mutants, { withoutTestClass }), undefined, noLink);
  assert.deepEqual([...summary.matchAll(/^\| . \| `(\w+)`/gmu)].map(([, name]) => name), ["zcl_weak_tests", "zcl_gap", "zcx_error"]);
  assert.deepEqual([...summary.matchAll(/<summary>(.*)<\/summary>/g)].map(([, title]) => title), [
    "<code>zcl_weak_tests</code>: 1 missed",
    "<code>zcl_gap</code>: 1 missed",
    "<code>zcx_error</code>: 1 missed",
    "🔴 2 classes without a test class: 3 missed",
  ]);
  assert.match(summary, /\*\*The tests noticed 2 and missed 6\.\*\*/);

  const onlyUntested = markdownSummary(report([missed("zcl_demo_1")], { withoutTestClass }), undefined, noLink);
  assert.doesNotMatch(onlyUntested, /\| Class \|/);
  assert.match(onlyUntested, /🔴 1 class without a test class: 1 missed/);
});

test("both reports say what the score is not about", () => {
  const leftOut = ["zbp_a", "zcl_b"];
  const all = report(MUTANTS, { leftOut });
  assert.match(markdownSummary(all, undefined, noLink), /\nNot checked, because left out in `abap_transpile\.json`: `zbp_a`, `zcl_b`\n/);
  assert.match(consoleReport(all, undefined), /\nNot checked, because left out in abap_transpile\.json: zbp_a, zcl_b\n/);

  const changes = report(MUTANTS, { leftOut, onlyChanges: true });
  assert.match(consoleReport(changes, undefined), /\nOnly changed code was checked, .*\nChanged, but not checked, because left out/);

  const many = Array.from({ length: 12 }, (_, index) => `zcl_${index}`);
  assert.match(consoleReport(report(MUTANTS, { leftOut: many }), undefined), /zcl_9 and 2 more\n/);
  assert.doesNotMatch(consoleReport(report(MUTANTS), undefined), /[Nn]ot checked|Only changed/);
});

test("both reports name the excluded classes, apart from those that abap_transpile.json leaves out", () => {
  const all = report(MUTANTS, { leftOut: ["zbp_a"], excluded: ["zcl_a_demo", "zcl_b_demo"] });
  assert.match(
    markdownSummary(all, undefined, noLink),
    /\nNot checked, because left out in `abap_transpile\.json`: `zbp_a`\n\nNot checked, because of the setting `exclude`: `zcl_a_demo`, `zcl_b_demo`\n/,
  );
  assert.match(
    consoleReport(all, undefined),
    /\nNot checked, because left out in abap_transpile\.json: zbp_a\nNot checked, because of the setting exclude: zcl_a_demo, zcl_b_demo\n/,
  );
  const changes = report(MUTANTS, { excluded: ["zcl_a_demo"], onlyChanges: true });
  assert.match(consoleReport(changes, undefined), /\nChanged, but not checked, because of the setting exclude: zcl_a_demo\n/);
});

test("unstable unit tests are pointed out next to the result", () => {
  const unstable = report([MUTANTS[0]!], { stable: false });
  assert.match(consoleReport(unstable, undefined), /--- Result\n🟢 100%[^\n]*\n⚠️ The unit tests failed when they ran again/);
  assert.match(markdownSummary(unstable, undefined, noLink), /#readme\)\n\n\*\*⚠️ The unit tests failed when they ran again/);
});

test("a long statement is cut, and is not mixed up with a change to its first line", () => {
  const statement = `result = VALUE #( ${"a = 1 ".repeat(40)}).`;
  const mutants = [
    mutant({ status: "survived", row: 7, before: "result = VALUE #( a = 1", after: "result = VALUE #( a = 2" }),
    mutant({ status: "survived", row: 7, before: statement, after: "(statement removed)" }),
  ];
  const lines = consoleReport(report(mutants), undefined).split("\n");
  assert.deepEqual(lines.slice(2, 8), [
    "src/zcl_a.clas.abap:7",
    "    - result = VALUE #( a = 1",
    "    + result = VALUE #( a = 2",
    "src/zcl_a.clas.abap:7",
    `    - ${statement.slice(0, 160)} ...`,
    "    + (statement removed)",
  ]);
});

test("many missed changes are folded on the summary page", () => {
  const mutants = Array.from({ length: 11 }, (_, index) => mutant({ status: "survived", row: index + 1 }));
  assert.match(markdownSummary(report(mutants), undefined, noLink), /<details><summary>/);
  assert.match(markdownSummary(report(mutants.slice(1)), undefined, noLink), /<details open><summary>/);
});

test("the summary page also explains when there was nothing to do, or a problem", () => {
  assert.match(markdownSummary(report([]), 80, noLink), /^## ⚪ Mutation testing\n\nNothing to check: .*\n\n\[How it works\]/);
  // Not the same as a pull request without ABAP
  assert.match(
    markdownSummary(report([], { onlyChanges: true, leftOut: ["zbp_a"] }), 80, noLink),
    /Nothing to check: [^\n]*\n\nChanged, but not checked, because left out in `abap_transpile\.json`: `zbp_a`\n/,
  );
  assert.match(markdownProblem("a\nb"), /^## 🔴 Mutation testing could not run\n\n````text\na\nb\n````\n/);
});

const WARNING = "::warning file=src/zcl_a.clas.abap,line=7,title=ABAP mutation testing::";
const BUG = "If that would be a bug, a test is missing.";
const EQUAL = "> and >= differ only when both sides are equal. Is there a test for that?";

test("a pull request gets a note for each place with a missed change", () => {
  assert.deepEqual(annotations(MUTANTS), [
    "::group::Notes in the pull request: 1",
    `${WARNING}All unit tests still pass if this line becomes one of these:%0AIF a >= b.%0AIF a <= b.%0A${BUG}%0A${EQUAL}`,
    "::endgroup::",
  ]);
  assert.deepEqual(annotations([mutant({ status: "killed" })]), []);
});

test("a note reads well for one change, for a removed statement, and for both", () => {
  const change = mutant({ status: "survived", row: 7, mutator: "arithmetic", before: "x = a + b.", after: "x = a - b." });
  const removal = { ...change, mutator: "statement removal", after: "(statement removed)" };
  const note = (...mutants: MutantResult[]) => annotations(mutants)[1]?.slice(WARNING.length).split("%0A");
  assert.deepEqual(note(change), ["All unit tests still pass if this line becomes:", "x = a - b.", BUG]);
  assert.deepEqual(note(removal), ["All unit tests still pass without this statement.", BUG]);
  assert.deepEqual(note(change, removal), [
    "All unit tests still pass if this line becomes:",
    "x = a - b.",
    "They also pass without this statement.",
    BUG,
  ]);
});

test("special characters do not break a note", () => {
  const [, note] = annotations([
    mutant({ status: "survived", file: "a,b:c.abap", mutator: "logical", after: "x = `50%`." }),
  ]);
  assert.equal(
    note,
    "::warning file=a%2Cb%3Ac.abap,line=1,title=ABAP mutation testing::" +
      `All unit tests still pass if this line becomes:%0Ax = \`50%25\`.%0A${BUG}`,
  );
});

test("GitHub shows ten notes, so the code that the pull request changed comes first", () => {
  const mutants = Array.from({ length: 12 }, (_, index) => mutant({ status: "survived", row: index + 1, changed: index === 11 }));
  const lines = annotations(mutants);
  assert.equal(lines[0], "::group::Notes in the pull request: 10 of 12, all are on the summary page");
  assert.deepEqual(lines.slice(1, -1).map((line) => /line=(\d+)/.exec(line)?.[1]), ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  assert.deepEqual(lines.map((line) => line.endsWith("%0AMore places are on the summary page of the run.")).indexOf(true), 10);
  assert.doesNotMatch(annotations(mutants.slice(0, 10)).join(), /More places/);
});

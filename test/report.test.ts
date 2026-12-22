import assert from "node:assert/strict";
import { test } from "node:test";
import type { MutantStatus, MutationReport } from "../src/engine.ts";
import { consoleReport } from "../src/report/console.ts";
import { markdownSummary } from "../src/report/summary.ts";
import { belowThreshold, percent } from "../src/report/text.ts";

function report(score: number | undefined, ...statuses: MutantStatus[]): MutationReport {
  const mutants = statuses.map((status, index) => ({
    mutator: "comparison boundary",
    file: "src/zcl_a.clas.abap",
    row: index + 1,
    column: 8,
    original: ">",
    replacement: ">=",
    lineBefore: "    IF a > b.",
    lineAfter: "    IF a >= b.",
    status,
  }));
  return { mutants, score };
}

test("a percentage is rounded down, but not because of a rounding error", () => {
  assert.equal(percent(0.849999), "84%");
  assert.equal(percent(0.29), "29%");
  assert.equal(percent(0.57), "57%");
  assert.equal(percent(1), "100%");
});

test("the threshold itself is enough, and no mutants are never below it", () => {
  assert.equal(belowThreshold(report(0.8, "killed"), 80), false);
  assert.equal(belowThreshold(report(0.7999, "killed"), 80), true);
  assert.equal(belowThreshold(report(0, "survived"), undefined), false);
  assert.equal(belowThreshold(report(undefined), 100), false);
});

test("the console report shows the survivors and the score", () => {
  assert.equal(
    consoleReport(report(0.6666, "killed", "survived", "timeout", "compile error"), 80),
    [
      "Survived, no test noticed these changes:",
      "",
      "src/zcl_a.clas.abap:2",
      "  - IF a > b.",
      "  + IF a >= b.",
      "",
      "4 mutants: 1 killed, 1 timeout, 1 survived, 1 compile error",
      "Score: 66%",
      "The score is below the threshold of 80%.",
    ].join("\n"),
  );
  assert.equal(consoleReport(report(1, "killed"), 80), "1 mutant: 1 killed, 0 survived\nScore: 100%");
  assert.match(consoleReport(report(undefined), 80), /^No mutants/);
});

test("the summary shows the same as Markdown", () => {
  assert.equal(
    markdownSummary(report(0.5, "killed", "survived"), 80),
    [
      "## Mutation testing: 50%",
      "",
      "2 mutants: 1 killed, 1 survived",
      "",
      "**The score is below the threshold of 80%.**",
      "",
      "### Survived",
      "",
      "No test noticed these changes:",
      "",
      "`src/zcl_a.clas.abap`, line 2",
      "",
      "````diff",
      "- IF a > b.",
      "+ IF a >= b.",
      "````",
      "",
    ].join("\n"),
  );
  assert.doesNotMatch(markdownSummary(report(1, "killed"), 80), /Survived/);
  assert.match(markdownSummary(report(undefined), 80), /No changed ABAP code/);
});

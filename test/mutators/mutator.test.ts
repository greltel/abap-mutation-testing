import assert from "node:assert/strict";
import { test } from "node:test";
import { allMutators } from "../../src/mutators/index.ts";
import { comparisonBoundary } from "../../src/mutators/comparison_boundary.ts";
import { applyMutation, findMutations } from "../../src/mutators/mutator.ts";
import { mutatedLines, parse, parseClass } from "../helpers.ts";

const mutation = { mutator: "test", row: 2, column: 6, original: ">=", replacement: ">" };

test("applyMutation changes only the given place", () => {
  assert.equal(applyMutation("IF a >= b.\nIF c >= d.\n", mutation), "IF a >= b.\nIF c > d.\n");
});

test("applyMutation keeps Windows line endings", () => {
  assert.equal(applyMutation("IF a >= b.\r\nIF c >= d.\r\n", mutation), "IF a >= b.\r\nIF c > d.\r\n");
});

test("applyMutation refuses a position that does not hold the original token", () => {
  assert.throws(() => applyMutation("IF a >= b.\nIF cc >= d.\n", mutation), /row 2, column 6/);
});

test("a token before the colon of a chained statement is one mutant", () => {
  assert.deepEqual(mutatedLines(comparisonBoundary, "CHECK a > : b, 1."), ["CHECK a >= : b, 1."]);
});

test("a token that comes from a macro is left alone", () => {
  const lines = ["DEFINE _m.", "  CHECK &1 >= &2.", "END-OF-DEFINITION.", "_m a b."];
  assert.deepEqual(mutatedLines(comparisonBoundary, ...lines), []);
});

test("only method bodies are mutated, not the definition of the class", () => {
  const { file } = parseClass("    METHODS run IMPORTING flag TYPE abap_bool DEFAULT abap_true.", ["CHECK flag = abap_false."]);
  assert.deepEqual(
    findMutations(file, allMutators).map(({ row, original, replacement }) => ({ row, original, replacement })),
    [
      { row: 7, original: "=", replacement: "<>" },
      { row: 7, original: "abap_false", replacement: "abap_true" },
    ],
  );
});

test("a test class is left alone, but not the other classes of its file", () => {
  const localClass = (name: string, addition: string) => [
    `CLASS ${name} DEFINITION${addition}.`,
    "  PUBLIC SECTION.",
    "    METHODS run IMPORTING a TYPE i.",
    "ENDCLASS.",
    `CLASS ${name} IMPLEMENTATION.`,
    "  METHOD run.",
    "    CHECK a > 1.",
    "  ENDMETHOD.",
    "ENDCLASS.",
  ];
  const source = [...localClass("lcl_double", " FOR TESTING"), ...localClass("lcl_code", "")].join("\n");
  assert.deepEqual(findMutations(parse("zcl_test.clas.locals_imp.abap", source), [comparisonBoundary]).map(({ row }) => row), [16]);
});

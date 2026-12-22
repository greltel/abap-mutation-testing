import assert from "node:assert/strict";
import { test } from "node:test";
import { comparisonNegation } from "../../src/mutators/comparison_negation.ts";
import { mutatedLines } from "../helpers.ts";

const mutants = (...statements: string[]) => mutatedLines(comparisonNegation, ...statements);

const operators = [
  ["=", "<>"],
  ["<>", "="],
  [">=", "<"],
  ["<", ">="],
  ["<=", ">"],
  [">", "<="],
  ["EQ", "NE"],
  ["NE", "EQ"],
  ["GE", "LT"],
  ["LT", "GE"],
  ["LE", "GT"],
  ["GT", "LE"],
  ["eq", "NE"],
];

for (const [original, replacement] of operators) {
  test(`negation: ${original} becomes ${replacement}`, () => {
    assert.deepEqual(mutants(`CHECK a ${original} b.`), [`CHECK a ${replacement} b.`]);
  });
}

test("negation: an assignment is not a comparison", () => {
  assert.deepEqual(
    mutants("DATA(x) = a.", "x = b.", "x = y = b.", "run( a = 1 b = 2 ).", "READ TABLE t INTO DATA(l) WITH KEY f = a."),
    [],
  );
});

test("negation: only the comparison of a mixed statement changes", () => {
  assert.deepEqual(mutants("DATA(x) = xsdbool( a = b )."), ["DATA(x) = xsdbool( a <> b )."]);
});

test("negation: conditions of loops and ABAP SQL are found", () => {
  assert.deepEqual(mutants("LOOP AT t INTO DATA(l) WHERE f = a.", "ENDLOOP."), ["LOOP AT t INTO DATA(l) WHERE f <> a."]);
  assert.deepEqual(mutants("SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mandt = '100'."), [
    "SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mandt <> '100'.",
  ]);
});

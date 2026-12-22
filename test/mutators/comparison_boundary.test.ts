import assert from "node:assert/strict";
import { test } from "node:test";
import { comparisonBoundary } from "../../src/mutators/comparison_boundary.ts";
import { mutatedLines } from "../helpers.ts";

const mutants = (...statements: string[]) => mutatedLines(comparisonBoundary, ...statements);

const operators = [
  [">=", ">"],
  [">", ">="],
  ["<=", "<"],
  ["<", "<="],
  ["GE", "GT"],
  ["GT", "GE"],
  ["LE", "LT"],
  ["LT", "LE"],
  ["ge", "GT"],
];

for (const [original, replacement] of operators) {
  test(`boundary: ${original} becomes ${replacement}`, () => {
    assert.deepEqual(mutants(`CHECK a ${original} b.`), [`CHECK a ${replacement} b.`]);
  });
}

test("boundary: equality has none", () => {
  assert.deepEqual(mutants("CHECK a = b.", "CHECK a <> b.", "CHECK a EQ b.", "CHECK a NE b."), []);
});

test("boundary: every comparison of a statement is its own mutant", () => {
  assert.deepEqual(mutants("IF a > 1 AND b < 5.", "ENDIF."), ["IF a >= 1 AND b < 5.", "IF a > 1 AND b <= 5."]);
});

test("boundary: comparisons inside expressions, loops and ABAP SQL are found", () => {
  assert.deepEqual(mutants("DATA(x) = COND i( WHEN a < b THEN 1 )."), ["DATA(x) = COND i( WHEN a <= b THEN 1 )."]);
  assert.deepEqual(mutants("LOOP AT t INTO DATA(l) WHERE f >= 3.", "ENDLOOP."), [
    "LOOP AT t INTO DATA(l) WHERE f > 3.",
  ]);
  assert.deepEqual(mutants("SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mandt >= '100'."), [
    "SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mandt > '100'.",
  ]);
});

test("boundary: strings, comments, component access and field symbols are left alone", () => {
  assert.deepEqual(
    mutants("DATA(x) = `a >= b`. \" a >= b", "* a >= b", "x = |a < b|.", "x = me->y.", "x = zcl_x=>y.", "<x> = 1."),
    [],
  );
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { arithmetic } from "../../src/mutators/arithmetic.ts";
import { mutatedLines } from "../helpers.ts";

const mutants = (...statements: string[]) => mutatedLines(arithmetic, ...statements);

const operators = [
  ["+", "-"],
  ["-", "+"],
  ["*", "/"],
  ["/", "*"],
  ["DIV", "MOD"],
  ["mod", "DIV"],
];

for (const [original, replacement] of operators) {
  test(`arithmetic: ${original} becomes ${replacement}`, () => {
    assert.deepEqual(mutants(`x = a ${original} b.`), [`x = a ${replacement} b.`]);
  });
}

test("arithmetic: every operator is its own mutant, also in brackets and conditions", () => {
  assert.deepEqual(mutants("x = a * ( b + 1 ).").sort(), ["x = a * ( b - 1 ).", "x = a / ( b + 1 )."]);
  assert.deepEqual(mutants("CHECK a + 1 > b."), ["CHECK a - 1 > b."]);
});

test("arithmetic: calculation assignments are found", () => {
  assert.deepEqual(mutants("x += 1."), ["x -= 1."]);
  assert.deepEqual(mutants("x *= a + b.").sort(), ["x *= a - b.", "x /= a + b."]);
});

test("arithmetic: calculations in ABAP SQL are found", () => {
  assert.deepEqual(mutants("SELECT a + b AS s FROM ztab INTO TABLE @DATA(r)."), [
    "SELECT a - b AS s FROM ztab INTO TABLE @DATA(r).",
  ]);
  assert.deepEqual(mutants("SELECT * FROM ztab WHERE a = b * c INTO TABLE @DATA(r)."), [
    "SELECT * FROM ztab WHERE a = b / c INTO TABLE @DATA(r).",
  ]);
});

test("arithmetic: signs, text offsets, component access and strings are left alone", () => {
  assert.deepEqual(mutants("SELECT * FROM ztab INTO TABLE @DATA(r).", "SELECT COUNT( * ) FROM ztab INTO @n.", "SELECT t~*, u~a FROM ztab AS t INNER JOIN zu AS u ON t~a = u~a INTO TABLE @DATA(r)."), []);
  assert.deepEqual(
    mutants("x = - 1.", "x = -1.", "x = text+2(3).", "x = line-field.", "x = |a + b|.", "x = `a + b`. \" a + b", "x = a && b."),
    [],
  );
});

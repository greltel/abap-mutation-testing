import assert from "node:assert/strict";
import { test } from "node:test";
import { logical } from "../../src/mutators/logical.ts";
import { mutatedLines } from "../helpers.ts";

const mutants = (...statements: string[]) => mutatedLines(logical, ...statements);

test("logical: AND and OR are swapped, one at a time", () => {
  assert.deepEqual(mutants("CHECK a = 1 AND b = 2."), ["CHECK a = 1 OR b = 2."]);
  assert.deepEqual(mutants("CHECK a = 1 or b = 2."), ["CHECK a = 1 AND b = 2."]);
  assert.deepEqual(mutants("CHECK a = 1 AND b = 2 AND a = b."), [
    "CHECK a = 1 OR b = 2 AND a = b.",
    "CHECK a = 1 AND b = 2 OR a = b.",
  ]);
});

test("logical: conditions in brackets and in expressions are found", () => {
  assert.deepEqual(mutants("CHECK a = 1 AND ( b = 2 OR b = 3 ).").sort(), [
    "CHECK a = 1 AND ( b = 2 AND b = 3 ).",
    "CHECK a = 1 OR ( b = 2 OR b = 3 ).",
  ]);
  assert.deepEqual(mutants("CHECK a = COND i( WHEN a = 1 AND b = 2 THEN 1 )."), [
    "CHECK a = COND i( WHEN a = 1 OR b = 2 THEN 1 ).",
  ]);
});

test("logical: conditions of loops and ABAP SQL are found", () => {
  assert.deepEqual(mutants("LOOP AT t INTO DATA(l) WHERE f = 1 AND g = 2.", "ENDLOOP."), [
    "LOOP AT t INTO DATA(l) WHERE f = 1 OR g = 2.",
  ]);
  assert.deepEqual(mutants("SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mandt = '1' AND ( mtext = 'a' OR mtext = 'b' ).").sort(), [
    "SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mandt = '1' AND ( mtext = 'a' AND mtext = 'b' ).",
    "SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mandt = '1' OR ( mtext = 'a' OR mtext = 'b' ).",
  ]);
});

test("logical: AND and OR with another meaning are left alone", () => {
  assert.deepEqual(
    mutants(
      "CHECK a BETWEEN 1 AND 2.",
      "SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mandt BETWEEN '1' AND '2'.",
      "COMMIT WORK AND WAIT.",
      "CASE a.",
      "  WHEN 1 OR 2.",
      "ENDCASE.",
      "DATA(x) = `a AND b`. \" a AND b",
    ),
    [],
  );
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { boolean } from "../../src/mutators/boolean.ts";
import { mutatedLines } from "../helpers.ts";

const mutants = (...statements: string[]) => mutatedLines(boolean, ...statements);

test("boolean: abap_true and abap_false are swapped", () => {
  assert.deepEqual(mutants("DATA(x) = abap_true."), ["DATA(x) = abap_false."]);
  assert.deepEqual(mutants("run( flag = ABAP_FALSE )."), ["run( flag = abap_true )."]);
  assert.deepEqual(mutants("CASE x.", "  WHEN abap_true.", "ENDCASE."), ["  WHEN abap_false."]);
});

test("boolean: a comparison for equality is left to the negation, which does the same", () => {
  assert.deepEqual(
    mutants(
      "CHECK x = abap_true.",
      "CHECK abap_true <> x.",
      "CHECK x EQ abap_false AND y NE abap_true.",
      "DATA(z) = xsdbool( run( ) = abap_true ).",
      "LOOP AT t INTO DATA(l) WHERE f = abap_true.",
      "ENDLOOP.",
      "SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mtext = @abap_true.",
    ),
    [],
  );
});

test("boolean: only the compared value itself is left out", () => {
  assert.deepEqual(mutants("CHECK run( abap_true ) = abap_true."), ["CHECK run( abap_false ) = abap_true."]);
  assert.deepEqual(mutants("CHECK x = COND #( WHEN y = 1 THEN abap_true )."), [
    "CHECK x = COND #( WHEN y = 1 THEN abap_false ).",
  ]);
});

test("boolean: strings, comments and other names are left alone", () => {
  assert.deepEqual(mutants("DATA(x) = `abap_true`. \" abap_true", "x = is_abap_true.", "x = 'X'."), []);
});

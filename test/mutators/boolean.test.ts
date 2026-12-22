import assert from "node:assert/strict";
import { test } from "node:test";
import { boolean } from "../../src/mutators/boolean.ts";
import { mutatedLines } from "../helpers.ts";

const mutants = (...statements: string[]) => mutatedLines(boolean, ...statements);

test("boolean: abap_true and abap_false are swapped", () => {
  assert.deepEqual(mutants("DATA(x) = abap_true."), ["DATA(x) = abap_false."]);
  assert.deepEqual(mutants("CHECK x = ABAP_FALSE."), ["CHECK x = abap_true."]);
  assert.deepEqual(mutants("SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mtext = @abap_true."), [
    "SELECT * FROM t000 INTO TABLE @DATA(r) WHERE mtext = @abap_false.",
  ]);
});

test("boolean: strings, comments and other names are left alone", () => {
  assert.deepEqual(mutants("DATA(x) = `abap_true`. \" abap_true", "x = is_abap_true.", "x = 'X'."), []);
});

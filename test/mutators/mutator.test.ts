import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMutation } from "../../src/mutators/mutator.ts";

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

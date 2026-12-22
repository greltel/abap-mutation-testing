import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMutation, findMutations } from "../../src/mutators/mutator.ts";
import { statementRemoval } from "../../src/mutators/statement_removal.ts";
import { parseMethod } from "../helpers.ts";

/** Returns the text of every statement that is taken out. */
function removed(...statements: string[]): string[] {
  return findMutations(parseMethod(...statements).file, [statementRemoval]).map((mutation) => mutation.before);
}

test("removal: statements that change data or call something", () => {
  const statements = [
    "x = 1.",
    "<x>-y = 1.",
    "ref ?= obj.",
    "x += 1.",
    "MOVE-CORRESPONDING a TO b.",
    "CLEAR x.",
    "obj->run( a = 1 ).",
    "zcl_x=>run( ).",
    "APPEND a TO t.",
    "INSERT a INTO TABLE t.",
    "MODIFY t FROM a INDEX 1.",
    "DELETE t WHERE a = 1.",
    "SORT t.",
    "UPDATE ztab SET a = 1.",
  ];
  assert.deepEqual(removed(...statements), statements);
});

test("removal: conditions, control flow and declarations stay", () => {
  assert.deepEqual(
    removed(
      "DATA x TYPE i VALUE 1.",
      "IF a > b.",
      "ELSE.",
      "ENDIF.",
      "RAISE EXCEPTION NEW zcx_x( ).",
      "RETURN.",
      "\" x = 1.",
    ),
    [],
  );
});

test("removal: a statement that declares something stays, the code after it needs it", () => {
  assert.deepEqual(removed("DATA(x) = 1.", "obj->run( IMPORTING e = DATA(y) ).", "MODIFY t FROM VALUE #( ) ASSIGNING FIELD-SYMBOL(<l>)."), []);
});

test("removal: the call of the super constructor stays, ABAP requires it", () => {
  assert.deepEqual(removed("super->constructor( a ).", "SUPER->CONSTRUCTOR( )."), []);
});

test("removal: chained statements and macros stay", () => {
  assert.deepEqual(removed("CLEAR: a, b.", "DEFINE _m.", "  CLEAR &1.", "END-OF-DEFINITION.", "_m a."), []);
});

test("removal: a statement over several lines goes as a whole, all other code keeps its row", () => {
  const { file, source } = parseMethod("a = 1.  b = VALUE #( c = 1", "             \" comment", "             d = 2 ).  e = 3.", "f = 4.");
  const mutation = findMutations(file, [statementRemoval])[1]!;
  assert.equal(mutation.before, "b = VALUE #( c = 1 d = 2 ).");
  assert.equal(mutation.after, "(statement removed)");
  assert.deepEqual([mutation.row, mutation.endRow], [7, 9]);
  assert.deepEqual(applyMutation(source, mutation).split("\n").slice(6, 10), ["a = 1.  ", "", "  e = 3.", "f = 4."]);
});

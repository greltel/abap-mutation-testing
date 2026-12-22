import { Expressions, Statements } from "@abaplint/core";
import type { Mutator } from "./mutator.ts";

/** Statements that change data or call something. The conditions around RETURN, RAISE or EXIT are mutated instead. */
const REMOVABLE = [
  Statements.Move,
  Statements.MoveCorresponding,
  Statements.Clear,
  Statements.Call,
  Statements.CallFunction,
  Statements.Append,
  Statements.InsertInternal,
  Statements.ModifyInternal,
  Statements.DeleteInternal,
  Statements.Sort,
  Statements.InsertDatabase,
  Statements.UpdateDatabase,
  Statements.ModifyDatabase,
  Statements.DeleteDatabase,
];

/** Without these the code after the statement is not valid. */
const DECLARATIONS = [Expressions.InlineData, Expressions.InlineFS];

/** Takes out an assignment, a method call or a change to a table. */
export const statementRemoval: Mutator = {
  name: "statement removal",
  find: (statement) =>
    REMOVABLE.some((type) => statement.get() instanceof type) &&
    !DECLARATIONS.some((declaration) => statement.findFirstExpression(declaration)) &&
    !/^super->constructor\b/i.test(statement.concatTokens())
      ? [{ removed: statement }]
      : [],
};

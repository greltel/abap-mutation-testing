import { Expressions, Nodes, Statements } from "@abaplint/core";
import type { Mutator } from "./mutator.ts";

const REPLACEMENTS = new Map([
  ["+", "-"],
  ["-", "+"],
  ["*", "/"],
  ["/", "*"],
  ["DIV", "MOD"],
  ["MOD", "DIV"],
  ["*=", "/="],
  ["/=", "*="],
]);

const OPERATORS = [Expressions.ArithOperator, Expressions.SQLArithmeticOperator];

/** In the fields and conditions of ABAP SQL the operator is a token of the expression itself, as in `a += 1`. */
const SQL_CALCULATIONS = [Expressions.SQLField, Expressions.SQLCompare];

/** Changes a calculation: `+` to `-`, `*` to `/`, `DIV` to `MOD`. A sign or the offset of a text is none. */
export const arithmetic: Mutator = {
  name: "arithmetic",
  find: (statement) =>
    [
      ...OPERATORS.flatMap((operator) => statement.findAllExpressionsRecursive(operator)),
      ...SQL_CALCULATIONS.flatMap((calculation) => statement.findAllExpressionsRecursive(calculation)).flatMap(ownTokens),
      ...(statement.get() instanceof Statements.Move ? ownTokens(statement) : []),
    ].flatMap((operator) => {
      const token = operator.getFirstToken();
      const replacement = REPLACEMENTS.get(token.getStr().toUpperCase());
      return replacement === undefined ? [] : [{ token, replacement }];
    }),
};

function ownTokens(node: Nodes.StatementNode | Nodes.ExpressionNode): Nodes.TokenNode[] {
  return node.getChildren().filter((child) => child instanceof Nodes.TokenNode);
}

import { Expressions, type Nodes } from "@abaplint/core";
import type { TokenChange } from "./mutator.ts";

/** Replaces the comparison operators of a statement, in ABAP and in ABAP SQL. An assignment has none. */
export function replaceOperators(
  statement: Nodes.StatementNode,
  replacements: ReadonlyMap<string, string>,
): TokenChange[] {
  return [
    ...statement.findAllExpressions(Expressions.CompareOperator),
    ...statement.findAllExpressions(Expressions.SQLCompareOperator),
  ].flatMap((operator) => {
    const token = operator.getFirstToken();
    const replacement = replacements.get(token.getStr().toUpperCase());
    return replacement === undefined ? [] : [{ token, replacement }];
  });
}

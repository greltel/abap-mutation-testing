import { Expressions, Nodes, type Token } from "@abaplint/core";
import type { Mutator } from "./mutator.ts";

const REPLACEMENTS = new Map([
  ["ABAP_TRUE", "abap_false"],
  ["ABAP_FALSE", "abap_true"],
]);

const COMPARISONS = [Expressions.Compare, Expressions.ComponentCompare, Expressions.SQLCompare];
const EQUALITY = new Set(["=", "<>", "EQ", "NE"]);

/** Swaps `abap_true` and `abap_false`, except where the negated comparison is already the same change. */
export const boolean: Mutator = {
  name: "boolean",
  find: (statement) => {
    const compared = comparedForEquality(statement);
    return statement.getTokens().flatMap((token) => {
      const replacement = REPLACEMENTS.get(token.getStr().toUpperCase());
      return replacement === undefined || compared.has(token) ? [] : [{ token, replacement }];
    });
  },
};

/** `flag <> abap_true` and `flag = abap_false` are the same, so one mutant of `flag = abap_true` is enough. */
function comparedForEquality(statement: Nodes.StatementNode): Set<Token> {
  return new Set(
    COMPARISONS.flatMap((comparison) => statement.findAllExpressionsRecursive(comparison))
      .map((comparison) => comparison.getChildren())
      .filter((parts) => parts.some((part) => EQUALITY.has(part.concatTokens().toUpperCase())))
      .flat()
      .filter((part) => part instanceof Nodes.ExpressionNode)
      .map((part) => part.getAllTokens().filter((token) => token.getStr() !== "@"))
      .flatMap((tokens) => (tokens.length === 1 ? tokens : [])),
  );
}

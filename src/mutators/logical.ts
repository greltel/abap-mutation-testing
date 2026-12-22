import { Expressions, Nodes } from "@abaplint/core";
import type { Mutator } from "./mutator.ts";

const REPLACEMENTS = new Map([
  ["AND", "OR"],
  ["OR", "AND"],
]);

const CONDITIONS = [Expressions.Cond, Expressions.ComponentCond, Expressions.SQLCond];

/**
 * Swaps `AND` and `OR` between conditions.
 * Only a condition has them as its own tokens, so BETWEEN 1 AND 2 or COMMIT WORK AND WAIT are left alone.
 */
export const logical: Mutator = {
  name: "logical",
  find: (statement) =>
    CONDITIONS.flatMap((condition) => statement.findAllExpressionsRecursive(condition))
      .flatMap((condition) => condition.getChildren())
      .filter((child) => child instanceof Nodes.TokenNode)
      .flatMap((child) => {
        const token = child.getFirstToken();
        const replacement = REPLACEMENTS.get(token.getStr().toUpperCase());
        return replacement === undefined ? [] : [{ token, replacement }];
      }),
};

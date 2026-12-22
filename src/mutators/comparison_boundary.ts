import { type ABAPFile, Expressions } from "@abaplint/core";
import type { Mutator, TokenChange } from "./mutator.ts";

const REPLACEMENTS = new Map([
  [">=", ">"],
  [">", ">="],
  ["<=", "<"],
  ["<", "<="],
  ["GE", "GT"],
  ["GT", "GE"],
  ["LE", "LT"],
  ["LT", "LE"],
]);

/** Moves the boundary of a comparison: `>=` to `>`, `LT` to `LE`, in ABAP and in ABAP SQL. */
export const comparisonBoundary: Mutator = {
  name: "comparison boundary",

  find(file: ABAPFile): TokenChange[] {
    return file
      .getStatements()
      .flatMap((statement) => [
        ...statement.findAllExpressions(Expressions.CompareOperator),
        ...statement.findAllExpressions(Expressions.SQLCompareOperator),
      ])
      .flatMap((operator) => {
        const token = operator.getFirstToken();
        const replacement = REPLACEMENTS.get(token.getStr().toUpperCase());
        return replacement === undefined ? [] : [{ token, replacement }];
      });
  },
};

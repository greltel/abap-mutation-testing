import { replaceOperators } from "./comparison.ts";
import type { Mutator } from "./mutator.ts";

const REPLACEMENTS = new Map([
  ["=", "<>"],
  ["<>", "="],
  [">=", "<"],
  ["<", ">="],
  ["<=", ">"],
  [">", "<="],
  ["EQ", "NE"],
  ["NE", "EQ"],
  ["GE", "LT"],
  ["LT", "GE"],
  ["LE", "GT"],
  ["GT", "LE"],
]);

/** Turns a comparison into its opposite: `=` to `<>`, `>` to `<=`. */
export const comparisonNegation: Mutator = {
  name: "comparison negation",
  find: (statement) => replaceOperators(statement, REPLACEMENTS),
};

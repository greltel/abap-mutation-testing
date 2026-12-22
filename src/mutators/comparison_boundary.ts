import { replaceOperators } from "./comparison.ts";
import type { Mutator } from "./mutator.ts";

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

/** Moves the boundary of a comparison: `>=` to `>`, `LT` to `LE`. */
export const comparisonBoundary: Mutator = {
  name: "comparison boundary",
  find: (statement) => replaceOperators(statement, REPLACEMENTS),
};

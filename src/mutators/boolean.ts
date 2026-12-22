import type { Mutator } from "./mutator.ts";

const REPLACEMENTS = new Map([
  ["ABAP_TRUE", "abap_false"],
  ["ABAP_FALSE", "abap_true"],
]);

/** Swaps `abap_true` and `abap_false`. */
export const boolean: Mutator = {
  name: "boolean",
  find: (statement) =>
    statement.getTokens().flatMap((token) => {
      const replacement = REPLACEMENTS.get(token.getStr().toUpperCase());
      return replacement === undefined ? [] : [{ token, replacement }];
    }),
};

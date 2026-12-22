import { type ABAPFile, type Token, VirtualPosition } from "@abaplint/core";

export interface TokenChange {
  token: Token;
  replacement: string;
}

/** Finds the tokens of a parsed file that it can change. It never sees raw text. */
export interface Mutator {
  readonly name: string;
  find(file: ABAPFile): TokenChange[];
}

/** One change to the source of a file. Row and column start at 1. */
export interface Mutation {
  mutator: string;
  row: number;
  column: number;
  original: string;
  replacement: string;
}

/** Runs the mutators on a file and returns every possible change to its source once. */
export function findMutations(file: ABAPFile, mutators: readonly Mutator[]): Mutation[] {
  const mutations = new Map<string, Mutation>();
  for (const mutator of mutators) {
    for (const { token, replacement } of mutator.find(file)) {
      // A token from a macro has the position of the macro call, there is nothing to replace there
      if (token.getStart() instanceof VirtualPosition) {
        continue;
      }
      const row = token.getRow();
      const column = token.getCol();
      // In a chained statement (CHECK a > : b, c.) several statements share the tokens before the colon
      mutations.set([mutator.name, row, column, replacement].join(), {
        mutator: mutator.name,
        row,
        column,
        original: token.getStr(),
        replacement,
      });
    }
  }
  return [...mutations.values()];
}

/** Returns the source with the mutation in it. */
export function applyMutation(source: string, mutation: Mutation): string {
  const lines = source.split("\n");
  const line = lines[mutation.row - 1] ?? "";
  const start = mutation.column - 1;
  const end = start + mutation.original.length;
  if (line.slice(start, end) !== mutation.original) {
    throw new Error(`Expected "${mutation.original}" in row ${mutation.row}, column ${mutation.column}`);
  }
  lines[mutation.row - 1] = line.slice(0, start) + mutation.replacement + line.slice(end);
  return lines.join("\n");
}

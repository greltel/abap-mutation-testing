import { type ABAPFile, Expressions, type Nodes, Statements, type Token, VirtualPosition } from "@abaplint/core";

export interface TokenChange {
  token: Token;
  replacement: string;
}

/** Finds the tokens of a statement that it can change. It never sees raw text. */
export interface Mutator {
  readonly name: string;
  find(statement: Nodes.StatementNode): TokenChange[];
}

/** One change to the source of a file. Row and column start at 1. */
export interface Mutation {
  mutator: string;
  row: number;
  column: number;
  original: string;
  replacement: string;
}

/** Runs the mutators on the method bodies of a file and returns every possible change to its source once. */
export function findMutations(file: ABAPFile, mutators: readonly Mutator[]): Mutation[] {
  const mutations = new Map<string, Mutation>();
  for (const statement of methodStatements(file)) {
    for (const mutator of mutators) {
      for (const { token, replacement } of mutator.find(statement)) {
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
  }
  return [...mutations.values()];
}

/**
 * The definition of a class is left alone: other classes depend on it, and only the class itself is transpiled again.
 * Test classes are not the code under test.
 */
function methodStatements(file: ABAPFile): Nodes.StatementNode[] {
  const testClasses = new Set(
    file
      .getInfo()
      .listClassDefinitions()
      .filter((definition) => definition.isForTesting)
      .map((definition) => definition.name.toUpperCase()),
  );
  let insideTestClass = false;
  let insideMethod = false;
  return file.getStatements().filter((statement) => {
    const type = statement.get();
    if (type instanceof Statements.ClassImplementation) {
      const name = statement.findFirstExpression(Expressions.ClassName)?.concatTokens().toUpperCase();
      insideTestClass = name !== undefined && testClasses.has(name);
    } else if (type instanceof Statements.MethodImplementation) {
      insideMethod = true;
    } else if (type instanceof Statements.EndMethod) {
      insideMethod = false;
    }
    return insideMethod && !insideTestClass;
  });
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

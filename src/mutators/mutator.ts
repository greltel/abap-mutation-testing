import { type ABAPFile, Expressions, Nodes, Statements, type Token, VirtualPosition } from "@abaplint/core";

/** What the reader sees in place of a statement that was taken out. */
export const REMOVED = "(statement removed)";

/** Another text for one token, or a statement to take out. */
export type Change = { token: Token; replacement: string } | { removed: Nodes.StatementNode };

/** Finds what it can change in a statement. It never sees raw text. */
export interface Mutator {
  readonly name: string;
  find(statement: Nodes.StatementNode): Change[];
}

/** One change to the source of a file. Rows and columns start at 1. */
export interface Mutation {
  mutator: string;
  row: number;
  column: number;
  /** The last row it touches, a statement can have several. */
  endRow: number;
  original: string;
  replacement: string;
  /** For the reader: the code without and with the change, each on one line. */
  before: string;
  after: string;
}

/** Runs the mutators on the method bodies of a file and returns every possible change to its source once. */
export function findMutations(file: ABAPFile, mutators: readonly Mutator[]): Mutation[] {
  const source = file.getRaw();
  const mutations = new Map<string, Mutation>();
  for (const statement of methodStatements(file)) {
    for (const mutator of mutators) {
      for (const change of mutator.find(statement)) {
        const mutation = "removed" in change ? removal(source, change.removed) : replacement(source, change);
        if (mutation !== undefined) {
          // In a chained statement (CHECK a > : b, c.) several statements share the tokens before the colon
          const key = [mutator.name, mutation.row, mutation.column, mutation.replacement].join();
          mutations.set(key, { mutator: mutator.name, ...mutation });
        }
      }
    }
  }
  return [...mutations.values()];
}

/** Returns the source with the mutation in it. */
export function applyMutation(source: string, mutation: Pick<Mutation, "row" | "column" | "original" | "replacement">): string {
  const { row, column, original, replacement } = mutation;
  const start = offsetOf(source, row, column);
  if (!source.startsWith(original, start)) {
    throw new Error(`Expected "${original}" in row ${row}, column ${column}`);
  }
  return source.slice(0, start) + replacement + source.slice(start + original.length);
}

function replacement(source: string, change: { token: Token; replacement: string }): Omit<Mutation, "mutator"> | undefined {
  const { token } = change;
  if (isFromMacro(token)) {
    return undefined;
  }
  const row = token.getRow();
  const place = { row, column: token.getCol(), endRow: row, original: token.getStr(), replacement: change.replacement };
  const line = (text: string) => text.split("\n")[row - 1]!.trim();
  return { ...place, before: line(source), after: line(applyMutation(source, place)) };
}

function removal(source: string, statement: Nodes.StatementNode): Omit<Mutation, "mutator"> | undefined {
  const first = statement.getFirstToken();
  const last = statement.getLastToken();
  // The parts of a chained statement (CLEAR: a, b.) cannot be taken out one by one
  if (isFromMacro(first) || isFromMacro(last) || statement.getColon() !== undefined) {
    return undefined;
  }
  const start = offsetOf(source, first.getRow(), first.getCol());
  const end = offsetOf(source, last.getRow(), last.getCol()) + last.getStr().length;
  const original = source.slice(start, end);
  return {
    row: first.getRow(),
    column: first.getCol(),
    endRow: last.getRow(),
    original,
    // The line breaks stay, so all other code keeps its row
    replacement: original.replace(/[^\r\n]/g, ""),
    before: statement.concatTokens(),
    after: REMOVED,
  };
}

/** A token from a macro has the position of the macro call, there is nothing to change there. */
function isFromMacro(token: Token): boolean {
  return token.getStart() instanceof VirtualPosition;
}

function offsetOf(source: string, row: number, column: number): number {
  let lineStart = 0;
  for (let line = 1; line < row; line++) {
    lineStart = source.indexOf("\n", lineStart) + 1;
  }
  return lineStart + column - 1;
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

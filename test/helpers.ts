import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";
import { type ABAPFile, ABAPObject, MemoryFile, Registry } from "@abaplint/core";
import { readConfig } from "../src/config.ts";
import type { MutantResult, MutationReport } from "../src/engine.ts";
import { resolveLibrary } from "../src/libs.ts";
import { applyMutation, findMutations, type Mutator } from "../src/mutators/mutator.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const CACHE = path.join(ROOT, ".cache");

/** Shared by all tests, so the library of the fixtures is fetched once. */
export const LIBRARY_CACHE = path.join(CACHE, "libs");

export function fixture(name: string): string {
  return path.join(ROOT, "test", "fixtures", name);
}

/** Creates a folder with the given files, and deletes it after the test. */
export function temporaryFolder(t: TestContext, files: Record<string, string> = {}): string {
  fs.mkdirSync(CACHE, { recursive: true });
  const folder = fs.mkdtempSync(path.join(CACHE, "test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  writeFiles(folder, files);
  return folder;
}

export function writeFiles(folder: string, files: Record<string, string>): void {
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    fs.writeFileSync(path.join(folder, name), content);
  }
}

/**
 * Copies a fixture into a temporary folder, without what an earlier run left in it.
 * The copy uses the library from the cache as a local folder, so it needs no network.
 */
export function copyOfFixture(t: TestContext, name: string, settings: object = {}): string {
  const folder = temporaryFolder(t);
  fs.cpSync(fixture(name), folder, { recursive: true, filter: (file) => !file.includes(".abap-mutation") });
  const library = resolveLibrary(readConfig(folder).libs[0]!, folder, LIBRARY_CACHE);
  const configFile = path.join(folder, "abap_transpile.json");
  const config = JSON.parse(fs.readFileSync(configFile, "utf8"));
  const libs = [{ folder: path.relative(folder, library) }];
  fs.writeFileSync(configFile, JSON.stringify({ ...config, libs, ...settings }));
  return folder;
}

/**
 * A class for the discount fixtures with mutants in its global class and in both kinds of local classes.
 * Its own test is the only one that notices the mutant that survives in discount-gap.
 */
export const DEMO_CLASS: Record<string, string> = {
  "src/zcl_discount_demo.clas.abap": [
    "CLASS zcl_discount_demo DEFINITION PUBLIC.",
    "  PUBLIC SECTION.",
    "    METHODS run RETURNING VALUE(result) TYPE i.",
    "ENDCLASS.",
    "CLASS zcl_discount_demo IMPLEMENTATION.",
    "  METHOD run.",
    "    result = NEW zcl_discount( )->percent( lcl_order=>amount( ) ).",
    "  ENDMETHOD.",
    "ENDCLASS.",
  ].join("\n"),
  "src/zcl_discount_demo.clas.locals_def.abap": [
    "CLASS lcl_price DEFINITION.",
    "  PUBLIC SECTION.",
    "    CLASS-METHODS single RETURNING VALUE(result) TYPE i.",
    "ENDCLASS.",
    "CLASS lcl_price IMPLEMENTATION.",
    "  METHOD single.",
    "    result = 50.",
    "  ENDMETHOD.",
    "ENDCLASS.",
  ].join("\n"),
  "src/zcl_discount_demo.clas.locals_imp.abap": [
    "CLASS lcl_order DEFINITION.",
    "  PUBLIC SECTION.",
    "    CLASS-METHODS amount RETURNING VALUE(result) TYPE i.",
    "ENDCLASS.",
    "CLASS lcl_order IMPLEMENTATION.",
    "  METHOD amount.",
    "    result = 2 * lcl_price=>single( ).",
    "  ENDMETHOD.",
    "ENDCLASS.",
  ].join("\n"),
  "src/zcl_discount_demo.clas.testclasses.abap": [
    "CLASS ltcl_demo DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.",
    "  PRIVATE SECTION.",
    "    METHODS order_of_100 FOR TESTING.",
    "ENDCLASS.",
    "CLASS ltcl_demo IMPLEMENTATION.",
    "  METHOD order_of_100.",
    "    cl_abap_unit_assert=>assert_equals( act = NEW zcl_discount_demo( )->run( ) exp = 10 ).",
    "  ENDMETHOD.",
    "ENDCLASS.",
  ].join("\n"),
};

/** Runs git with a fixed author, and independent of the configuration of the machine. */
export function git(folder: string, ...args: string[]): string {
  const config = ["user.name=test", "user.email=test@example.com", "commit.gpgsign=false", "init.defaultBranch=main"];
  return execFileSync("git", [...config.flatMap((setting) => ["-c", setting]), ...args], {
    cwd: folder,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/** Commits everything in the folder and returns the commit id. */
export function commitAll(folder: string, message: string): string {
  git(folder, "add", "--all");
  git(folder, "commit", "--quiet", "--message", message);
  return git(folder, "rev-parse", "HEAD");
}

/** Wraps statements in a method of a class and parses it. */
export function parseMethod(...statements: string[]): { file: ABAPFile; source: string } {
  return parseClass("    METHODS run IMPORTING a TYPE i b TYPE i.", statements);
}

export function parseClass(definition: string, statements: string[]): { file: ABAPFile; source: string } {
  const source = [
    "CLASS zcl_test DEFINITION PUBLIC.",
    "  PUBLIC SECTION.",
    definition,
    "ENDCLASS.",
    "CLASS zcl_test IMPLEMENTATION.",
    "  METHOD run.",
    ...statements,
    "  ENDMETHOD.",
    "ENDCLASS.",
  ].join("\n");
  return { file: parse("zcl_test.clas.abap", source), source };
}

export function parse(filename: string, source: string): ABAPFile {
  const registry = new Registry().addFile(new MemoryFile(filename, source)).parse();
  return (registry.getFirstObject() as ABAPObject).getABAPFiles()[0]!;
}

/** Returns the changed code of every mutant one mutator makes from the statements of a method, without empty lines. */
export function mutatedLines(mutator: Mutator, ...statements: string[]): string[] {
  const { file, source } = parseMethod(...statements);
  return findMutations(file, [mutator]).map((mutation) => {
    const lines = applyMutation(source, mutation).split("\n").slice(mutation.row - 1, mutation.endRow);
    return lines.filter((line) => line.trim() !== "").join("\n");
  });
}

/** A mutant for tests of the reports, `IF a > b.` with another operator. */
export function mutant(values: Partial<MutantResult> & Pick<MutantResult, "status">): MutantResult {
  const className = values.className ?? "zcl_a";
  return {
    mutator: "comparison boundary",
    className,
    file: `src/${className}.clas.abap`,
    changed: true,
    row: 1,
    column: 10,
    endRow: values.row ?? 1,
    original: ">",
    replacement: ">=",
    before: "IF a > b.",
    after: "IF a >= b.",
    ...values,
  };
}

/** A report about the whole project, unless the values say something else. */
export function report(mutants: MutantResult[], values: Partial<MutationReport> = {}): MutationReport {
  return { tests: 3, mutants, stable: true, onlyChanges: false, leftOut: [], excluded: [], withoutTestClass: [], ...values };
}

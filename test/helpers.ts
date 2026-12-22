import fs from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";
import { type ABAPFile, ABAPObject, MemoryFile, Registry } from "@abaplint/core";

const ROOT = path.resolve(import.meta.dirname, "..");

const CACHE = path.join(ROOT, ".cache");

/** Shared by all tests, so the library of the fixtures is fetched once. */
export const LIBRARY_CACHE = path.join(CACHE, "libs");

export function fixture(name: string): string {
  return path.join(ROOT, "test", "fixtures", name);
}

/**
 * Creates a folder with the given files, and deletes it after the test.
 * It is inside the repo, because transpiled code must find @abaplint/runtime in a parent folder.
 */
export function temporaryFolder(t: TestContext, files: Record<string, string> = {}): string {
  fs.mkdirSync(CACHE, { recursive: true });
  const folder = fs.mkdtempSync(path.join(CACHE, "test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    fs.writeFileSync(path.join(folder, name), content);
  }
  return folder;
}

/** Wraps statements in a method of a class and parses it. */
export function parseMethod(...statements: string[]): { file: ABAPFile; source: string } {
  const source = [
    "CLASS zcl_test DEFINITION PUBLIC.",
    "  PUBLIC SECTION.",
    "    METHODS run IMPORTING a TYPE i b TYPE i.",
    "ENDCLASS.",
    "CLASS zcl_test IMPLEMENTATION.",
    "  METHOD run.",
    ...statements,
    "  ENDMETHOD.",
    "ENDCLASS.",
  ].join("\n");
  const registry = new Registry().addFile(new MemoryFile("zcl_test.clas.abap", source)).parse();
  const [file] = (registry.getObject("CLAS", "ZCL_TEST") as ABAPObject).getABAPFiles();
  return { file: file!, source };
}

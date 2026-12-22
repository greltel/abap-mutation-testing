import assert from "node:assert/strict";
import { before, test } from "node:test";
import { type IRegistry, MemoryFile } from "@abaplint/core";
import { readConfig } from "../src/config.ts";
import { resolveLibrary } from "../src/libs.ts";
import { buildRegistry, readProjectFiles } from "../src/project.ts";
import { type GeneratedFile, ProjectTranspiler } from "../src/transpile.ts";
import { fixture, LIBRARY_CACHE } from "./helpers.ts";

const FOLDER = fixture("discount-covered");
const CLASS_FILE = "zcl_discount.clas.abap";

/** The fixture as a new registry, optionally with one more or one changed file. */
function registryWith(...changes: MemoryFile[]): IRegistry {
  const config = readConfig(FOLDER);
  const registry = buildRegistry(readProjectFiles(FOLDER, config), FOLDER, config, LIBRARY_CACHE);
  changes.forEach((file) => registry.addFile(file));
  return registry;
}

const transpileAll = (registry: IRegistry) => ProjectTranspiler.create(registry, readConfig(FOLDER).options);

/** Asserts that the files of one object are exactly what a full transpile gives for them. */
function assertSameAsFull(files: readonly GeneratedFile[], full: ProjectTranspiler): void {
  assert.ok(files.length > 0);
  for (const file of files) {
    assert.equal(file.code, full.files.find((other) => other.path === file.path)?.code, file.path);
  }
}

function transpileObject(transpiler: ProjectTranspiler, filename: string, source: string): GeneratedFile[] {
  const result = transpiler.transpileWith(filename, source);
  assert.ok(result.valid, JSON.stringify(result));
  return result.files;
}

let original: ProjectTranspiler;
let source: string;

before(async () => {
  const registry = registryWith();
  source = registry.getFileByName(CLASS_FILE)!.getRaw();
  original = await transpileAll(registry);
});

test("an unchanged class gives the same output as the full transpile", () => {
  const files = transpileObject(original, CLASS_FILE, source);
  assert.deepEqual(files.map((file) => file.path).sort(), [
    "zcl_discount.clas.mjs",
    "zcl_discount.clas.testclasses.mjs",
  ]);
  assertSameAsFull(files, original);
});

test("a changed class gives the same output as a full transpile of the changed project", async () => {
  const changed = source.replace("amount >= 100.", "amount > 100.");
  assert.notEqual(changed, source);

  const files = transpileObject(original, CLASS_FILE, changed);

  assertSameAsFull(files, await transpileAll(registryWith(new MemoryFile(CLASS_FILE, changed))));
  assert.notEqual(files[0]!.code, original.files.find((file) => file.path === files[0]!.path)!.code);
});

test("a class over 250 lines that others inherit from gives the same output as the full transpile", async () => {
  const methods = Array.from({ length: 60 }, (_, index) => `m${index}`);
  const parent = [
    "CLASS zcl_parent DEFINITION PUBLIC CREATE PUBLIC.",
    "  PUBLIC SECTION.",
    ...methods.map((name) => `    METHODS ${name} IMPORTING a TYPE i RETURNING VALUE(r) TYPE i.`),
    "ENDCLASS.",
    "CLASS zcl_parent IMPLEMENTATION.",
    ...methods.flatMap((name) => [`  METHOD ${name}.`, "    DO a TIMES.", "      r = r + sy-index.", "    ENDDO.", "  ENDMETHOD."]),
    "ENDCLASS.",
  ].join("\n");
  const child = [
    "CLASS zcl_child DEFINITION PUBLIC INHERITING FROM zcl_parent CREATE PUBLIC.",
    "  PUBLIC SECTION.",
    "    METHODS m1 REDEFINITION.",
    "ENDCLASS.",
    "CLASS zcl_child IMPLEMENTATION.",
    "  METHOD m1.",
    "    r = super->m1( a ) + 1.",
    "  ENDMETHOD.",
    "ENDCLASS.",
  ].join("\n");
  assert.ok(parent.split("\n").length > 250);

  const full = await transpileAll(
    registryWith(new MemoryFile("zcl_parent.clas.abap", parent), new MemoryFile("zcl_child.clas.abap", child)),
  );

  // More than once, as with many mutants of one class: a run must not depend on the one before it
  assertSameAsFull(transpileObject(full, "zcl_parent.clas.abap", parent), full);
  assertSameAsFull(transpileObject(full, "zcl_parent.clas.abap", parent), full);
  assertSameAsFull(transpileObject(full, "zcl_child.clas.abap", child), full);
});

test("every class of open-abap-core gives the same output on its own as in the full transpile", async () => {
  const config = readConfig(FOLDER);
  const library = resolveLibrary(config.libs[0]!, FOLDER, LIBRARY_CACHE);
  const files = readProjectFiles(library, { ...config, inputFolders: ["src"], excludeFilter: [/\.testclasses\.abap$/] });
  const full = await transpileAll(buildRegistry(files, library, { ...config, libs: [] }, LIBRARY_CACHE));
  const classes = files.filter((file) => file.filename.endsWith(".clas.abap"));
  assert.ok(classes.length > 250);
  for (const { filename, source } of classes) {
    assertSameAsFull(transpileObject(full, filename, source), full);
  }
});

test("invalid ABAP is reported and does not stay in the project", () => {
  const invalid = [
    ["resultat 20.", /zcl_discount\.clas\.abap:21 Unknown statement/],
    ["resultat = 20.", /zcl_discount\.clas\.abap:21 .*resultat/i],
    // Only an error with the transpiler's own configuration, abaplint's default accepts unknown SAP classes
    ["result = cl_not_there=>value( ).", /zcl_discount\.clas\.abap:21 .*cl_not_there/i],
  ] as const;
  for (const [statement, message] of invalid) {
    const result = original.transpileWith(CLASS_FILE, source.replace("result = 20.", statement));
    assert.ok(!result.valid, statement);
    assert.match(result.errors[0]!, message);
  }

  assert.equal(original.parsedFile(CLASS_FILE).getRaw(), source);
  assertSameAsFull(transpileObject(original, CLASS_FILE, source), original);
});

test("code that abaplint accepts and the transpiler does not is reported as invalid", () => {
  const unsupported = source
    .replace("PUBLIC SECTION.", "PUBLIC SECTION.\n    METHODS then.")
    .replace(/ENDCLASS\.\s*$/, "  METHOD then.\n  ENDMETHOD.\nENDCLASS.\n");
  const result = original.transpileWith(CLASS_FILE, unsupported);
  assert.deepEqual(result, { valid: false, errors: ['Method name "then" not allowed'] });
  assertSameAsFull(transpileObject(original, CLASS_FILE, source), original);
});

test("a project that does not transpile is an error with the place in it", async () => {
  const broken = new MemoryFile(CLASS_FILE, source.replace("result = 20.", "resultat = 20."));
  await assert.rejects(transpileAll(registryWith(broken)), /does not transpile:\n.*resultat.*zcl_discount\.clas\.abap:21/i);
});

test("skipped object types give no warning, anything else still does", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const registry = registryWith();
  const getObjects = registry.getObjects.bind(registry);
  t.mock.method(registry, "getObjects", () => {
    console.warn("something else");
    return getObjects();
  }, { times: 1 });
  await transpileAll(registry);
  assert.deepEqual(warn.mock.calls.map((call) => call.arguments[0]), ["something else"]);
});

test("a file outside the project is refused", () => {
  assert.throws(() => original.transpileWith("zcl_other.clas.abap", ""), /zcl_other\.clas\.abap/);
});

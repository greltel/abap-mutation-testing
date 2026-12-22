import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { Changes } from "../src/diff.ts";
import { type EngineOptions, runMutationTesting, WORK_FOLDER } from "../src/engine.ts";
import type { Mutator } from "../src/mutators/mutator.ts";
import { scoreOf } from "../src/score.ts";
import { copyOfFixture, fixture, LIBRARY_CACHE, writeFiles } from "./helpers.ts";

const CLASS_FILE = "src/zcl_discount.clas.abap";
const TEST_FILE = "src/zcl_discount.clas.testclasses.abap";

/** Path and hash of every file of a project, without what the tool itself writes. */
function snapshot(folder: string): Record<string, string> {
  const files = fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)))
    .filter((file) => !file.startsWith(WORK_FOLDER));
  const hash = (file: string) => createHash("sha256").update(fs.readFileSync(path.join(folder, file))).digest("hex");
  return Object.fromEntries(files.map((file) => [file, hash(file)]));
}

async function runFolder(folder: string, options: EngineOptions = {}) {
  const before = snapshot(folder);
  const report = await runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE, ...options });
  assert.deepEqual(snapshot(folder), before, "the project must not change on disk");
  return {
    score: scoreOf(report.mutants).share,
    mutants: report.mutants.map((mutant) => {
      const change = mutant.replacement.trim() === "" ? "removed" : `${mutant.original} ${mutant.replacement}`;
      return `${mutant.row} ${change} ${mutant.status}`;
    }),
  };
}

test("without the boundary test one mutant survives", async () => {
  assert.deepEqual(await runFolder(fixture("discount-gap")), {
    mutants: [
      "20 >= > killed",
      "20 >= < killed",
      "21 removed killed",
      "22 >= > survived",
      "22 >= < killed",
      "23 removed killed",
    ],
    score: 5 / 6,
  });
});

test("with the boundary test no mutant survives", async () => {
  assert.deepEqual(await runFolder(fixture("discount-covered")), {
    mutants: [
      "20 >= > killed",
      "20 >= < killed",
      "21 removed killed",
      "22 >= > killed",
      "22 >= < killed",
      "23 removed killed",
    ],
    score: 1,
  });
});

test("the two discount fixtures differ only in their unit tests", () => {
  const gap = snapshot(fixture("discount-gap"));
  const covered = snapshot(fixture("discount-covered"));
  const different = Object.keys(gap).filter((file) => gap[file] !== covered[file]);
  assert.deepEqual(different, [path.normalize(TEST_FILE)]);
});

test("a survivor is reported with its file and line", async () => {
  const report = await runMutationTesting(fixture("discount-gap"), { cacheFolder: LIBRARY_CACHE });
  const survivor = report.mutants.find((mutant) => mutant.status === "survived");
  assert.equal(report.tests, 3);
  assert.equal(survivor?.className, "zcl_discount");
  assert.equal(survivor?.file, CLASS_FILE);
  assert.equal(survivor?.before, "ELSEIF amount >= 100.");
  assert.equal(survivor?.after, "ELSEIF amount > 100.");
});

test("several workers give the same result in the same order, and leave no mutant behind", async (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  const progress: string[] = [];
  const alone = await runFolder(folder, { workers: 1 });
  const together = await runFolder(folder, { workers: 3, onMutant: ({ status }) => progress.push(status) });
  assert.deepEqual(together, alone);
  assert.deepEqual(progress.sort(), ["killed", "killed", "killed", "killed", "killed", "survived"]);

  const output = path.join(folder, WORK_FOLDER, "out");
  assert.deepEqual(fs.readdirSync(output).sort(), ["1", "2", "3"]);
  for (const worker of ["1", "2", "3"]) {
    const code = fs.readFileSync(path.join(output, worker, "zcl_discount.clas.mjs"), "utf8");
    assert.deepEqual(code.match(/abap\.compare\.\w+/g), ["abap.compare.ge", "abap.compare.ge"]);
  }
});

test("there are never more workers than mutants", async (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  await runFolder(folder, { workers: 64 });
  assert.equal(fs.readdirSync(path.join(folder, WORK_FOLDER, "out")).length, 6);
});

test("an error in one worker ends the run", async (t) => {
  const onMutant = () => {
    throw new Error("broken");
  };
  await assert.rejects(runFolder(copyOfFixture(t, "discount-gap"), { workers: 2, onMutant }), /broken/);
});

test("the work folder ignores itself", async (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  await runFolder(folder);
  assert.equal(fs.readFileSync(path.join(folder, WORK_FOLDER, ".gitignore"), "utf8"), "*\n");
});

test("only changed rows are mutated, or the whole class if its tests changed", async (t) => {
  const folder = fs.realpathSync(copyOfFixture(t, "discount-gap"));
  const changes = (file: string, rows: number[]): Changes => new Map([[path.join(folder, file), new Set(rows)]]);

  const changedRow = await runFolder(folder, { changes: changes(CLASS_FILE, [5, 22]) });
  assert.deepEqual(changedRow.mutants, ["22 >= > survived", "22 >= < killed"]);

  const changedTest = await runFolder(folder, { changes: changes(TEST_FILE, []) });
  assert.equal(changedTest.mutants.length, 6);

  const both: Changes = new Map([...changes(TEST_FILE, []), ...changes(CLASS_FILE, [22])]);
  const report = await runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE, changes: both });
  assert.deepEqual(report.mutants.map(({ row, changed }) => [row, changed]), [
    [20, false],
    [20, false],
    [21, false],
    [22, true],
    [22, true],
    [23, false],
  ]);

  // The statement starts in row 25 and the change is in its last row
  const source = fs.readFileSync(path.join(folder, CLASS_FILE), "utf8");
  writeFiles(folder, { [CLASS_FILE]: source.replace("    ENDIF.", "    ENDIF.\n    result = result\n           + 0.") });
  assert.deepEqual((await runFolder(folder, { changes: changes(CLASS_FILE, [26]) })).mutants, [
    "26 + - survived",
    "25 removed survived",
  ]);

  assert.deepEqual(await runFolder(folder, { changes: changes(CLASS_FILE, [5]) }), { mutants: [], score: undefined });
  assert.deepEqual(await runFolder(folder, { changes: new Map() }), { mutants: [], score: undefined });
});

test("a mutant that never ends counts as detected", async (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  writeFiles(folder, {
    [CLASS_FILE]: fs
      .readFileSync(path.join(folder, CLASS_FILE), "utf8")
      .replace("    IF amount >= 1000.", "    DATA(done) = abap_false.\n    WHILE done = abap_false.\n      done = abap_true.\n    ENDWHILE.\n    IF amount >= 1000."),
  });
  const row = 22;
  const rows: Changes = new Map([[fs.realpathSync(path.join(folder, CLASS_FILE)), new Set([row])]]);
  assert.deepEqual(await runFolder(folder, { changes: rows }), {
    mutants: [`${row} abap_true abap_false timeout`, `${row} removed timeout`],
    score: 1,
  });
});

test("local classes are mutated like the global class, and share its tests", async (t) => {
  const folder = fs.realpathSync(copyOfFixture(t, "discount-gap"));
  const local = "src/zcl_discount.clas.locals_imp.abap";
  const source = fs.readFileSync(path.join(folder, CLASS_FILE), "utf8");
  writeFiles(folder, {
    [CLASS_FILE]: source.replace(/    " amount[^]*?ENDIF\./, "    result = lcl_scale=>percent( amount )."),
    [local]: [
      "CLASS lcl_scale DEFINITION.",
      "  PUBLIC SECTION.",
      "    CLASS-METHODS percent IMPORTING amount TYPE i RETURNING VALUE(result) TYPE i.",
      "ENDCLASS.",
      "CLASS lcl_scale IMPLEMENTATION.",
      "  METHOD percent.",
      "    result = COND #( WHEN amount >= 1000 THEN 20 WHEN amount >= 100 THEN 10 ).",
      "  ENDMETHOD.",
      "ENDCLASS.",
    ].join("\n"),
  });
  const localMutants = ["7 >= > killed", "7 >= > survived", "7 >= < killed", "7 >= < killed", "7 removed killed"];
  const expected = ["19 removed killed", ...localMutants];
  const perClass: [string, number][] = [];
  const options: EngineOptions = { onBaseline: ({ mutantsPerClass }) => perClass.push(...mutantsPerClass) };
  assert.deepEqual((await runFolder(folder, options)).mutants, expected);
  assert.deepEqual(perClass, [["zcl_discount", 6]]);

  const changes: Changes = new Map([[path.join(folder, TEST_FILE), new Set<number>()]]);
  assert.deepEqual((await runFolder(folder, { changes })).mutants, expected);
});

test("a global test class is not mutated", async (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  writeFiles(folder, {
    "src/zcl_double.clas.abap": [
      "CLASS zcl_double DEFINITION PUBLIC FOR TESTING CREATE PUBLIC.",
      "  PUBLIC SECTION.",
      "    METHODS run RETURNING VALUE(result) TYPE abap_bool.",
      "ENDCLASS.",
      "CLASS zcl_double IMPLEMENTATION.",
      "  METHOD run.",
      "    result = abap_true.",
      "  ENDMETHOD.",
      "ENDCLASS.",
    ].join("\n"),
  });
  assert.equal((await runFolder(folder)).mutants.length, 6);
});

test("the setup script runs from its own place", async (t) => {
  // From output_folder, as for abap_transpile
  const setup = { filename: "../scripts/setup.mjs", preFunction: "setup" };
  const folder = copyOfFixture(t, "discount-gap", { output_folder: "output", options: { addCommonJS: true, setup } });
  writeFiles(folder, {
    "scripts/setup.mjs": [
      'import fs from "node:fs";',
      'import { name } from "./name.mjs";',
      "export async function setup(abap, schemas, insert) {",
      "  fs.writeFileSync(new URL(name, import.meta.url), typeof abap.Classes + Array.isArray(schemas.sqlite) + Array.isArray(insert));",
      "}",
    ].join("\n"),
    "scripts/name.mjs": 'export const name = "result.txt";',
  });
  const report = await runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE });
  assert.equal(scoreOf(report.mutants).share, 5 / 6);
  assert.equal(fs.readFileSync(path.join(folder, "scripts", "result.txt"), "utf8"), "objecttruetrue");

  fs.rmSync(path.join(folder, "scripts", "setup.mjs"));
  await assert.rejects(runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE }), /Setup script not found: .*setup\.mjs/);
});

test("the report knows what was left out, and which classes have no test class", async (t) => {
  const folder = fs.realpathSync(copyOfFixture(t, "discount-gap", { exclude_filter: ["zcl_left_out", "zcl_changed"] }));
  const extra = (name: string) =>
    `CLASS ${name} DEFINITION PUBLIC.\n  PUBLIC SECTION.\n    METHODS run.\n    DATA x TYPE i.\nENDCLASS.\n` +
    `CLASS ${name} IMPLEMENTATION.\n  METHOD run.\n    x = 1.\n  ENDMETHOD.\nENDCLASS.\n`;
  writeFiles(folder, {
    "src/zcl_left_out.clas.abap": extra("zcl_left_out"),
    "src/zcl_changed.clas.abap": extra("zcl_changed"),
    "src/zcl_changed.clas.locals_imp.abap": "",
    "src/zcl_no_tests.clas.abap": extra("zcl_no_tests"),
  });
  const all = await runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE });
  assert.equal(all.onlyChanges, false);
  assert.deepEqual(all.leftOut, ["zcl_changed", "zcl_left_out"]);
  assert.deepEqual(all.withoutTestClass, ["zcl_no_tests"]);

  // Only the local classes of zcl_changed changed
  const changes: Changes = new Map([[path.join(folder, "src/zcl_changed.clas.locals_imp.abap"), "all"]]);
  const changed = await runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE, changes });
  assert.equal(changed.onlyChanges, true);
  assert.deepEqual(changed.mutants, []);
  assert.deepEqual(changed.leftOut, ["zcl_changed"]);
});

test("a mutant that says nothing about the tests does not count", async (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  const replace = (from: string, to: string): Mutator => ({
    name: "test",
    find: (statement) =>
      statement.getTokens().flatMap((token) => (token.getStr() === from ? [{ token, replacement: to }] : [])),
  });
  const run = (mutator: Mutator) =>
    runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE, mutators: [mutator], changes: undefined });

  const sameInAbap = (await run(replace("result", "RESULT"))).mutants;
  assert.deepEqual(new Set(sameInAbap.map(({ status }) => status)), new Set(["untestable"]));
  assert.match(sameInAbap[0]?.problem ?? "", /no difference in the generated code/);

  const invalid = (await run(replace("amount", "missing"))).mutants;
  assert.deepEqual(new Set(invalid.map(({ status }) => status)), new Set(["untestable"]));
  assert.match(invalid[0]?.problem ?? "", /^Not valid ABAP: zcl_discount\.clas\.abap:20 .*missing/);
});

test("unit tests that fail at the end without a change are unstable", async (t) => {
  // Before the first test and after each of the 6 mutants the setup works, at the end it does not
  const setup = { filename: "../setup.mjs", preFunction: "setup" };
  const folder = copyOfFixture(t, "discount-gap", { output_folder: "output", options: { addCommonJS: true, setup } });
  const script = (limit: number) => ({
    "setup.mjs": [
      'import fs from "node:fs";',
      "export async function setup() {",
      '  const file = new URL("runs.txt", import.meta.url);',
      '  fs.appendFileSync(file, "x");',
      `  if (fs.readFileSync(file, "utf8").length > ${limit}) throw new Error("full");`,
      "}",
    ].join("\n"),
    "runs.txt": "",
  });
  const options = { cacheFolder: LIBRARY_CACHE, workers: 1 };
  writeFiles(folder, script(7));
  assert.equal((await runMutationTesting(folder, options)).stable, false);
  writeFiles(folder, script(8));
  assert.equal((await runMutationTesting(folder, options)).stable, true);
});

test("a project whose tests already fail is refused", async (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  const source = fs.readFileSync(path.join(folder, CLASS_FILE), "utf8");
  writeFiles(folder, { [CLASS_FILE]: source.replace("amount >= 1000.", "amount > 1000.") });
  await assert.rejects(runFolder(folder), /do not pass without mutants \(failed\)[^]*given_1000_then_20_percent/i);
});

test("a project without unit tests is refused", async (t) => {
  const folder = copyOfFixture(t, "discount-gap");
  fs.rmSync(path.join(folder, TEST_FILE));
  await assert.rejects(runFolder(folder), /no ABAP Unit tests/);
});

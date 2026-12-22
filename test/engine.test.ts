import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { runMutationTesting, WORK_FOLDER } from "../src/engine.ts";
import { fixture, LIBRARY_CACHE, temporaryFolder } from "./helpers.ts";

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

async function runFixture(name: string) {
  const folder = fixture(name);
  const before = snapshot(folder);
  const report = await runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE });
  assert.deepEqual(snapshot(folder), before, "the project must not change on disk");
  return {
    score: report.score,
    mutants: report.mutants.map((mutant) => `${mutant.row} ${mutant.original} ${mutant.replacement} ${mutant.status}`),
  };
}

test("without the boundary test one mutant survives", async () => {
  assert.deepEqual(await runFixture("discount-gap"), {
    mutants: ["20 >= > killed", "22 >= > survived"],
    score: 0.5,
  });
});

test("with the boundary test no mutant survives", async () => {
  assert.deepEqual(await runFixture("discount-covered"), {
    mutants: ["20 >= > killed", "22 >= > killed"],
    score: 1,
  });
});

test("the last mutant does not stay in the output folder", async () => {
  await runFixture("discount-gap");
  const output = path.join(fixture("discount-gap"), WORK_FOLDER, "out", "zcl_discount.clas.mjs");
  const comparisons = fs.readFileSync(output, "utf8").match(/abap\.compare\.\w+/g);
  assert.deepEqual(comparisons, ["abap.compare.ge", "abap.compare.ge"]);
});

test("a project whose tests already fail is refused", async (t) => {
  const folder = temporaryFolder(t);
  fs.cpSync(fixture("discount-gap"), folder, { recursive: true, filter: (file) => !file.includes(WORK_FOLDER) });
  const classFile = path.join(folder, "src", "zcl_discount.clas.abap");
  fs.writeFileSync(classFile, fs.readFileSync(classFile, "utf8").replace("amount >= 1000.", "amount > 1000."));

  await assert.rejects(
    runMutationTesting(folder, { cacheFolder: LIBRARY_CACHE }),
    /do not pass without mutants \(failed\)[^]*given_1000_then_20_percent/i,
  );
});

test("the two discount fixtures differ only in their unit tests", () => {
  const gap = snapshot(fixture("discount-gap"));
  const covered = snapshot(fixture("discount-covered"));
  const different = Object.keys(gap).filter((file) => gap[file] !== covered[file]);
  assert.deepEqual(different, [path.join("src", "zcl_discount.clas.testclasses.abap")]);
});

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { type MutantResult, runMutationTesting } from "../src/engine.ts";
import { allMutators } from "../src/mutators/index.ts";
import { fixture, LIBRARY_CACHE } from "./helpers.ts";

const FOLDER = fixture("known-answers");

/** The answers stand next to the code, for example `result = a + b. " => [- killed] [removed killed]`. */
function expectedAnswers(): string[] {
  const files = fs.readdirSync(path.join(FOLDER, "src")).filter((file) => /\.clas\.(locals_imp\.)?abap$/.test(file));
  return files.flatMap((file) =>
    fs
      .readFileSync(path.join(FOLDER, "src", file), "utf8")
      .split("\n")
      .flatMap((line, index) => {
        const answers = / " => (.*)$/.exec(line)?.[1] ?? "";
        return [...answers.matchAll(/\[(.+?)\]/g)].map(([, answer]) => `src/${file}:${index + 1} ${answer}`);
      }),
  );
}

function answer({ file, row, replacement, status }: MutantResult): string {
  return `${file}:${row} ${replacement.trim() === "" ? "removed" : replacement} ${status}`;
}

test("every mutant of the fixture with known answers gets its answer, and there are no others", async () => {
  const { mutants } = await runMutationTesting(FOLDER, { cacheFolder: LIBRARY_CACHE });
  assert.deepEqual(mutants.map(answer).sort(), expectedAnswers().sort());

  // The fixture is only worth something if it covers all mutators, with both answers
  const covered = new Set(mutants.map(({ mutator, status }) => `${mutator}: ${status}`));
  for (const { name } of allMutators) {
    assert.ok(covered.has(`${name}: killed`), `${name} has no killed mutant`);
    assert.ok(covered.has(`${name}: survived`) || name === "boolean", `${name} has no surviving mutant`);
  }
});

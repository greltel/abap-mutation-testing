/**
 * Checks our engine against the official abap_transpile, in a way that shares nothing with it but the list of mutants:
 * every mutant is written into a copy of the project, transpiled as a whole and tested. Both must give the same status.
 *
 * Usage: node test/official/compare.ts <project folder>
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { CONFIG_FILENAME, readConfig } from "../../src/config.ts";
import { type MutantResult, runMutationTesting, WORK_FOLDER } from "../../src/engine.ts";
import { resolveLibrary } from "../../src/libs.ts";
import { applyMutation } from "../../src/mutators/mutator.ts";
import { LIBRARY_CACHE } from "../helpers.ts";

const TIME_LIMIT = 20_000;
const TRANSPILER = createRequire(import.meta.url).resolve("@abaplint/transpiler-cli/abap_transpile");

const project = fs.realpathSync(process.argv[2] ?? ".");
const { mutants } = await runMutationTesting(project, { cacheFolder: LIBRARY_CACHE });
console.log(`${mutants.length} mutants from our engine, now each of them with abap_transpile`);

const unchanged = undefined;
const queue: (MutantResult | undefined)[] = [unchanged, ...mutants];
const differences: string[] = [];
await Promise.all(Array.from({ length: os.availableParallelism() }, (_, index) => worker(index)));

if (differences.length > 0) {
  console.log(`\n${differences.length} differences:\n${differences.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("All of them have the same status, and the unchanged project passes.");
}

async function worker(index: number): Promise<void> {
  const copy = copyProject(index);
  while (queue.length > 0) {
    const mutant = queue.shift();
    const expected = mutant?.status ?? "survived";
    const status = await officialStatus(copy, mutant);
    if (status !== expected) {
      const place = mutant ? `${mutant.file}:${mutant.row} ${mutant.before} => ${mutant.after}` : "the unchanged project";
      differences.push(`${place}\n    ours: ${expected}, abap_transpile: ${status}`);
    }
  }
  fs.rmSync(copy, { recursive: true, force: true });
}

/** Next to the library cache, so the generated code finds the packages of this repository. */
function copyProject(index: number): string {
  const copy = path.join(LIBRARY_CACHE, "..", `official-${process.pid}-${index}`);
  const skipped = new Set([WORK_FOLDER, ".git", "node_modules", "output"]);
  fs.cpSync(project, copy, { recursive: true, filter: (file) => !skipped.has(path.basename(file)) });
  if (fs.existsSync(path.join(project, "node_modules"))) {
    fs.symlinkSync(path.join(project, "node_modules"), path.join(copy, "node_modules"), "junction");
  }
  // The libraries as local folders, so not every mutant fetches them again
  const config = JSON.parse(fs.readFileSync(path.join(copy, CONFIG_FILENAME), "utf8"));
  readConfig(project).libs.forEach((library, position) => {
    const folder = resolveLibrary(library, project, LIBRARY_CACHE);
    config.libs[position] = { ...config.libs[position], folder: path.relative(copy, folder) };
  });
  fs.writeFileSync(path.join(copy, CONFIG_FILENAME), JSON.stringify(config));
  return copy;
}

async function officialStatus(copy: string, mutant: MutantResult | undefined): Promise<string> {
  const file = mutant && path.join(copy, mutant.file);
  const source = file && fs.readFileSync(file, "utf8");
  if (mutant && file && source) {
    fs.writeFileSync(file, applyMutation(source, mutant));
  }
  try {
    const output = path.join(copy, readConfig(copy).outputFolder);
    fs.rmSync(output, { recursive: true, force: true });
    if ((await exitCode(copy, TRANSPILER)) !== 0) {
      return "not transpiled";
    }
    const code = await exitCode(copy, path.join(output, "index.mjs"));
    return code === 0 ? "survived" : code === "timeout" ? "timeout" : "killed";
  } finally {
    if (file && source) {
      fs.writeFileSync(file, source);
    }
  }
}

function exitCode(cwd: string, script: string): Promise<number | null | "timeout"> {
  return new Promise((resolve, reject) => {
    let timedOut = false;
    const child = spawn(process.execPath, [script], { cwd, stdio: "ignore" });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, TIME_LIMIT);
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve(timedOut ? "timeout" : code);
    });
  });
}

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { type ProjectConfig, readConfig } from "./config.ts";
import type { Changes } from "./diff.ts";
import { UserError } from "./errors.ts";
import { allMutators } from "./mutators/index.ts";
import { applyMutation, findMutations, type Mutation, type Mutator } from "./mutators/mutator.ts";
import { buildRegistry, filesLeftOut, readProjectFiles, type SourceFile } from "./project.ts";
import { brokenCode, TestRunner } from "./runner.ts";
import { type GeneratedFile, ProjectTranspiler, type TranspilerOptions } from "./transpile.ts";

/** Untestable mutants say nothing about the unit tests, so they do not count. */
export type MutantStatus = "killed" | "timeout" | "survived" | "untestable";

export interface MutantResult extends Mutation {
  /** The global class, also for a mutant in one of its local classes. */
  className: string;
  /** Relative to the project folder, with forward slashes. */
  file: string;
  /** The code itself changed, and not only the tests of its class. Always true if everything is mutated. */
  changed: boolean;
  status: MutantStatus;
  /** Why it is untestable. */
  problem?: string;
}

export interface MutationReport {
  /** How many unit tests ran for each mutant, 0 if there was nothing to mutate. */
  tests: number;
  mutants: MutantResult[];
  /** False if the unit tests failed at the end without any change. Then every result can be wrong. */
  stable: boolean;
  /** Only changed code was mutated, and not the whole project. */
  onlyChanges: boolean;
  /** Classes that abap_transpile.json leaves out, of all classes or of the changed ones. */
  leftOut: string[];
  /** Classes that are not mutated because of the option exclude, of all classes or of the changed ones. */
  excluded: string[];
  /** Mutated classes without a test class of their own. */
  withoutTestClass: string[];
}

/** The unit tests passed without mutants, now the mutants follow. */
export interface Baseline {
  tests: number;
  milliseconds: number;
  mutantsPerClass: ReadonlyMap<string, number>;
}

export interface EngineOptions {
  /** Relative to the project folder, by default abap_transpile.json. */
  configFile?: string | undefined;
  /** Mutate only what changed, by default everything. */
  changes?: Changes | undefined;
  /** Names of global classes that are not mutated, * stands for any characters. Their unit tests still run. */
  exclude?: readonly string[] | undefined;
  /** Where fetched libraries are kept, by default inside the work folder. */
  cacheFolder?: string | undefined;
  /** By default all of them. */
  mutators?: readonly Mutator[] | undefined;
  /** How many mutants to test at the same time, by default one for each processor core. */
  workers?: number | undefined;
  onBaseline?: (baseline: Baseline) => void;
  onMutant?: (mutant: MutantResult) => void;
}

/** Everything the tool writes goes into this folder of the project. */
export const WORK_FOLDER = ".abap-mutation";

const BASELINE_TIMEOUT = 10 * 60_000;
const MINIMUM_TIMEOUT = 10_000;
const TIMEOUT_FACTOR = 5;

interface Mutant {
  file: SourceFile;
  mutation: Mutation;
  changed: boolean;
}

/** Mutates the classes of a project one change at a time and runs all its unit tests for each. */
export async function runMutationTesting(folder: string, options: EngineOptions = {}): Promise<MutationReport> {
  const projectFolder = fs.realpathSync(folder);
  const config = readConfig(projectFolder, options.configFile);
  const files = readProjectFiles(projectFolder, config);
  // Of the whole project, because most pull requests do not change an excluded class
  const allClasses = [...files.filter(isMutable).map(classNameOf), ...classesLeftOut(projectFolder, config, undefined)];
  const excluded = matchingClasses(options.exclude ?? [], allClasses);
  const inScope = files.filter((file) => isMutable(file) && changedRows(file, options.changes) !== undefined);
  const nothing: MutationReport = {
    tests: 0,
    mutants: [],
    stable: true,
    onlyChanges: options.changes !== undefined,
    leftOut: classesLeftOut(projectFolder, config, options.changes),
    excluded: [...new Set(inScope.map(classNameOf))].filter((name) => excluded.has(name)),
    withoutTestClass: [],
  };
  const candidates = inScope.filter((file) => !excluded.has(classNameOf(file)));
  if (candidates.length === 0) {
    return nothing;
  }

  const workFolder = createWorkFolder(projectFolder);
  const registry = buildRegistry(files, projectFolder, config, options.cacheFolder ?? path.join(workFolder, "libs"));
  const outputFolder = path.join(workFolder, "out");
  fs.rmSync(outputFolder, { recursive: true, force: true });
  const workerFolder = (worker: number) => path.join(outputFolder, String(worker));
  const transpiler = await ProjectTranspiler.create(
    registry,
    withSetupFrom(path.resolve(projectFolder, config.outputFolder), workerFolder(1), config.options),
  );
  const mutants = candidates.flatMap((file) => findMutants(transpiler, file, options));
  if (mutants.length === 0) {
    return nothing;
  }

  const createRunner = (worker: number): TestRunner => {
    const runner = new TestRunner(workerFolder(worker), projectFolder);
    runner.write(transpiler.files);
    return runner;
  };
  const firstRunner = createRunner(1);
  const baseline = await runBaseline(firstRunner);
  const perClass = Map.groupBy(mutants, ({ file }) => classNameOf(file));
  options.onBaseline?.({ ...baseline, mutantsPerClass: new Map([...perClass].map(([name, all]) => [name, all.length])) });

  const timeout = Math.max(MINIMUM_TIMEOUT, baseline.milliseconds * TIMEOUT_FACTOR);
  const workers = Math.min(options.workers ?? os.availableParallelism(), mutants.length);
  const runners = [firstRunner];
  while (runners.length < workers) {
    runners.push(createRunner(runners.length + 1));
  }
  const results = await inParallel(runners, mutants, async (runner, mutant) => {
    const result = await testMutant(transpiler, runner, projectFolder, mutant, timeout);
    options.onMutant?.(result);
    return result;
  });
  // Every worker has the original code again. All at once, because tests can also get in the way of each other
  const again = await Promise.all(runners.map((runner) => runner.run(timeout)));
  const withTestClass = new Set(files.filter((file) => isTestClass(file.path)).map(classNameOf));
  return {
    ...nothing,
    tests: baseline.tests,
    mutants: results,
    stable: again.every(({ status }) => status === "passed"),
    withoutTestClass: [...perClass.keys()].filter((name) => !withTestClass.has(name)),
  };
}

/** Every worker takes the next item as soon as it is free. The results keep the order of the items. */
async function inParallel<Worker, Item, Result>(
  workers: readonly Worker[],
  items: readonly Item[],
  action: (worker: Worker, item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results = new Array<Result>(items.length);
  let next = 0;
  const settled = await Promise.allSettled(
    workers.map(async (worker) => {
      while (next < items.length) {
        const index = next++;
        try {
          results[index] = await action(worker, items[index]!);
        } catch (error) {
          next = items.length; // the other workers stop too
          throw error;
        }
      }
    }),
  );
  // Only now, so no worker still has a process running
  const failure = settled.find((worker) => worker.status === "rejected");
  if (failure !== undefined) {
    throw failure.reason;
  }
  return results;
}

/** A global class and its local classes, which often hold most of the logic. */
function isMutable(file: SourceFile): boolean {
  return /\.clas(\.locals_(def|imp))?\.abap$/i.test(file.filename);
}

function isTestClass(file: string): boolean {
  return /\.clas\.testclasses\.abap$/i.test(file);
}

function classNameOf({ filename }: Pick<SourceFile, "filename">): string {
  return filename.split(".")[0]!.toLowerCase();
}

/** A class of which only the tests are left out does not count, its code is still mutated. */
function classesLeftOut(projectFolder: string, config: ProjectConfig, changes: Changes | undefined): string[] {
  const files = filesLeftOut(projectFolder, config).map((file) => ({ path: file, filename: path.basename(file) }));
  const classes = files.filter(({ filename }) => /\.clas\.abap$/i.test(filename)).map(classNameOf);
  const changed = new Set(files.filter((file) => changes?.has(file.path)).map(classNameOf));
  return classes.filter((name) => changes === undefined || changed.has(name));
}

/** The classes that match a pattern of the option exclude. A pattern without any class is most likely a typo. */
function matchingClasses(patterns: readonly string[], classes: readonly string[]): ReadonlySet<string> {
  const names = patterns.map((pattern) => pattern.trim()).filter((pattern) => pattern !== "");
  return new Set(
    names.flatMap((pattern) => {
      const regex = new RegExp(`^${pattern.replace(/[^\w*]/g, "\\$&").replace(/\*+/g, ".*")}$`, "i");
      const matches = classes.filter((name) => regex.test(name));
      if (matches.length === 0) {
        throw new UserError(
          `exclude: no class of the project matches "${pattern}".\n` +
            "Each entry is the name of one global class, * stands for any characters.",
        );
      }
      return matches;
    }),
  );
}

/** The rows of a file that may be mutated, or undefined if it did not change. */
function changedRows(file: SourceFile, changes: Changes | undefined): ReadonlySet<number> | "all" | undefined {
  if (changes === undefined) {
    return "all";
  }
  // Changed tests can affect every line of their class
  const testClasses = file.path.replace(/\.clas(\.\w+)?\.abap$/i, ".clas.testclasses.abap");
  return changes.has(testClasses) ? "all" : changes.get(file.path);
}

function findMutants(transpiler: ProjectTranspiler, file: SourceFile, { changes, mutators }: EngineOptions): Mutant[] {
  const rows = changedRows(file, changes);
  const ownRows = changes === undefined ? "all" : changes.get(file.path);
  return findMutations(transpiler.parsedFile(file.filename), mutators ?? allMutators)
    .filter((mutation) => touches(mutation, rows))
    .map((mutation) => ({ file, mutation, changed: touches(mutation, ownRows) }));
}

function touches({ row, endRow }: Mutation, rows: ReadonlySet<number> | "all" | undefined): boolean {
  return rows === "all" || [...(rows ?? [])].some((changed) => changed >= row && changed <= endRow);
}

/** Creates the work folder with a .gitignore in it, so the project does not need one for it. */
function createWorkFolder(projectFolder: string): string {
  const workFolder = path.join(projectFolder, WORK_FOLDER);
  fs.mkdirSync(workFolder, { recursive: true });
  fs.writeFileSync(path.join(workFolder, ".gitignore"), "*\n");
  return workFolder;
}

/** The path of the setup script is relative to the output folder, and ours is another one than in the project. */
function withSetupFrom(projectOutput: string, ourOutput: string, options: TranspilerOptions): TranspilerOptions {
  if (options.setup === undefined) {
    return options;
  }
  const script = path.resolve(projectOutput, options.setup.filename);
  if (!fs.existsSync(script)) {
    throw new UserError(`Setup script not found: ${script}`);
  }
  const filename = path.relative(ourOutput, script).replaceAll("\\", "/");
  return { ...options, setup: { ...options.setup, filename } };
}

async function runBaseline(runner: TestRunner): Promise<{ tests: number; milliseconds: number }> {
  const { status, output, milliseconds } = await runner.run(BASELINE_TIMEOUT);
  if (status !== "passed") {
    const hint = output.includes("ERR_MODULE_NOT_FOUND") ? "\nA package is missing, run npm ci first." : "";
    throw new UserError(`The unit tests do not pass without mutants (${status}):\n${output.slice(-5_000)}${hint}`);
  }
  const tests = output.match(/: running [^\s,]+$/gm)?.length ?? 0;
  if (tests === 0) {
    throw new UserError("The project has no ABAP Unit tests that run off-stack, so there is nothing to check.");
  }
  return { tests, milliseconds };
}

async function testMutant(
  transpiler: ProjectTranspiler,
  runner: TestRunner,
  projectFolder: string,
  { file, mutation, changed }: Mutant,
  timeout: number,
): Promise<MutantResult> {
  const result = (status: MutantStatus, problem?: string): MutantResult => ({
    ...mutation,
    className: classNameOf(file),
    file: path.relative(projectFolder, file.path).replaceAll("\\", "/"),
    changed,
    status,
    ...(problem !== undefined && { problem }),
  });

  const transpiled = transpiler.transpileWith(file.filename, applyMutation(file.source, mutation));
  if (!transpiled.valid) {
    return result("untestable", `Not valid ABAP: ${transpiled.errors[0]}`);
  }
  const paths = new Set(transpiled.files.map((generated) => generated.path));
  const originals = transpiler.files.filter((original) => paths.has(original.path));
  if (sameCode(transpiled.files, originals)) {
    // It would survive any test
    return result("untestable", "The change makes no difference in the generated code");
  }

  runner.write(transpiled.files);
  try {
    const run = await runner.run(timeout);
    switch (run.status) {
      case "passed":
        return result("survived");
      case "failed":
        return result("killed");
      case "timeout":
        return result("timeout");
      case "broken":
        return result("untestable", `The generated code is broken: ${brokenCode(run.output)}`);
    }
  } finally {
    runner.write(originals);
  }
}

function sameCode(files: readonly GeneratedFile[], others: readonly GeneratedFile[]): boolean {
  const codes = new Map(others.map((other) => [other.path, other.code]));
  return files.every((file) => codes.get(file.path) === file.code);
}

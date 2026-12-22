import fs from "node:fs";
import path from "node:path";
import { readConfig } from "./config.ts";
import type { Changes } from "./diff.ts";
import { UserError } from "./errors.ts";
import { allMutators } from "./mutators/index.ts";
import { applyMutation, findMutations, type Mutation } from "./mutators/mutator.ts";
import { buildRegistry, readProjectFiles, type SourceFile } from "./project.ts";
import { TestRunner } from "./runner.ts";
import { ProjectTranspiler, type TranspilerOptions } from "./transpile.ts";

export type MutantStatus = "killed" | "timeout" | "survived" | "compile error";

export interface MutantResult extends Mutation {
  /** Relative to the project folder, with forward slashes. */
  file: string;
  /** The whole line, before and after the mutation. */
  lineBefore: string;
  lineAfter: string;
  status: MutantStatus;
}

export interface MutationReport {
  mutants: MutantResult[];
  /** Share of the valid mutants the tests detected, 0 to 1. Undefined if there were none. */
  score: number | undefined;
}

export interface EngineOptions {
  /** Relative to the project folder, by default abap_transpile.json. */
  configFile?: string | undefined;
  /** Mutate only what changed, by default everything. */
  changes?: Changes | undefined;
  /** Where fetched libraries are kept, by default inside the work folder. */
  cacheFolder?: string | undefined;
  onBaseline?: (tests: number, milliseconds: number, mutants: number) => void;
  onMutant?: (status: MutantStatus) => void;
}

/** Everything the tool writes goes into this folder of the project. */
export const WORK_FOLDER = ".abap-mutation";

const BASELINE_TIMEOUT = 10 * 60_000;
const MINIMUM_TIMEOUT = 10_000;
const TIMEOUT_FACTOR = 5;

interface Mutant {
  file: SourceFile;
  mutation: Mutation;
}

/** Mutates the classes of a project one change at a time and runs all its unit tests for each. */
export async function runMutationTesting(folder: string, options: EngineOptions = {}): Promise<MutationReport> {
  const projectFolder = fs.realpathSync(folder);
  const config = readConfig(projectFolder, options.configFile);
  const files = readProjectFiles(projectFolder, config);
  const candidates = files.filter((file) => isMutable(file) && changedRows(file, options.changes) !== undefined);
  if (candidates.length === 0) {
    return { mutants: [], score: undefined };
  }

  const workFolder = createWorkFolder(projectFolder);
  const registry = buildRegistry(files, projectFolder, config, options.cacheFolder ?? path.join(workFolder, "libs"));
  const outputFolder = path.join(workFolder, "out");
  const transpiler = await ProjectTranspiler.create(
    registry,
    withSetupFrom(path.resolve(projectFolder, config.outputFolder), outputFolder, config.options),
  );
  const mutants = candidates.flatMap((file) => findMutants(transpiler, file, options.changes));
  if (mutants.length === 0) {
    return { mutants: [], score: undefined };
  }

  const runner = new TestRunner(outputFolder, projectFolder);
  runner.write(transpiler.files);
  const baseline = await runBaseline(runner);
  options.onBaseline?.(baseline.tests, baseline.milliseconds, mutants.length);

  const timeout = Math.max(MINIMUM_TIMEOUT, baseline.milliseconds * TIMEOUT_FACTOR);
  const results: MutantResult[] = [];
  for (const mutant of mutants) {
    const result = await testMutant(transpiler, runner, projectFolder, mutant, timeout);
    options.onMutant?.(result.status);
    results.push(result);
  }
  return { mutants: results, score: score(results) };
}

/** A global class and its local classes, which often hold most of the logic. */
function isMutable(file: SourceFile): boolean {
  return /\.clas(\.locals_(def|imp))?\.abap$/i.test(file.filename);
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

function findMutants(transpiler: ProjectTranspiler, file: SourceFile, changes: Changes | undefined): Mutant[] {
  const rows = changedRows(file, changes);
  return findMutations(transpiler.parsedFile(file.filename), allMutators)
    .filter((mutation) => rows === "all" || rows?.has(mutation.row))
    .map((mutation) => ({ file, mutation }));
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
  { file, mutation }: Mutant,
  timeout: number,
): Promise<MutantResult> {
  const source = applyMutation(file.source, mutation);
  const lineOf = (text: string) => text.split("\n")[mutation.row - 1]!.trimEnd();
  const result = (status: MutantStatus): MutantResult => ({
    ...mutation,
    file: path.relative(projectFolder, file.path).replaceAll("\\", "/"),
    lineBefore: lineOf(file.source),
    lineAfter: lineOf(source),
    status,
  });

  const transpiled = transpiler.transpileWith(file.filename, source);
  if (!transpiled.valid) {
    return result("compile error");
  }
  runner.write(transpiled.files);
  try {
    const { status } = await runner.run(timeout);
    return result(status === "passed" ? "survived" : status === "failed" ? "killed" : "timeout");
  } finally {
    const changed = new Set(transpiled.files.map((generated) => generated.path));
    runner.write(transpiler.files.filter((original) => changed.has(original.path)));
  }
}

function score(mutants: readonly MutantResult[]): number | undefined {
  const count = (...statuses: MutantStatus[]) => mutants.filter((mutant) => statuses.includes(mutant.status)).length;
  const detected = count("killed", "timeout");
  const valid = detected + count("survived");
  return valid === 0 ? undefined : detected / valid;
}

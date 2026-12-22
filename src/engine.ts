import path from "node:path";
import { readConfig } from "./config.ts";
import { allMutators } from "./mutators/index.ts";
import { applyMutation, findMutations, type Mutation } from "./mutators/mutator.ts";
import { loadProject, type SourceFile } from "./project.ts";
import { TestRunner } from "./runner.ts";
import { ProjectTranspiler } from "./transpile.ts";

export type MutantStatus = "killed" | "timeout" | "survived" | "compile error";

export interface MutantResult extends Mutation {
  filename: string;
  status: MutantStatus;
}

export interface MutationReport {
  mutants: MutantResult[];
  /** Share of the valid mutants the tests detected, 0 to 1. Undefined if there were none. */
  score: number | undefined;
}

/** Everything the tool writes goes into this folder of the project. */
export const WORK_FOLDER = ".abap-mutation";

const BASELINE_TIMEOUT = 5 * 60_000;
const MINIMUM_TIMEOUT = 10_000;
const TIMEOUT_FACTOR = 5;

export interface EngineOptions {
  /** Where fetched libraries are kept, by default inside the work folder. */
  cacheFolder?: string;
}

/** Mutates the classes of a project one change at a time and runs all its unit tests for each. */
export async function runMutationTesting(projectFolder: string, engineOptions: EngineOptions = {}): Promise<MutationReport> {
  const workFolder = path.resolve(projectFolder, WORK_FOLDER);
  const config = readConfig(projectFolder);
  const project = loadProject(projectFolder, config, engineOptions.cacheFolder ?? path.join(workFolder, "libs"));
  const transpiler = await ProjectTranspiler.create(project.registry, config.options);

  const runner = new TestRunner(path.join(workFolder, "out"), projectFolder);
  runner.write(transpiler.files);
  const baseline = await runner.run(BASELINE_TIMEOUT);
  if (baseline.status !== "passed") {
    throw new Error(`The unit tests do not pass without mutants (${baseline.status}):\n${baseline.output}`);
  }
  const timeout = Math.max(MINIMUM_TIMEOUT, baseline.milliseconds * TIMEOUT_FACTOR);

  const mutants: MutantResult[] = [];
  for (const file of project.files.filter(isMutable)) {
    for (const mutation of findMutations(transpiler.parsedFile(file.filename), allMutators)) {
      const status = await testMutant(transpiler, runner, file, mutation, timeout);
      mutants.push({ ...mutation, filename: file.filename, status });
    }
  }
  return { mutants, score: score(mutants) };
}

function isMutable(file: SourceFile): boolean {
  return file.filename.toLowerCase().endsWith(".clas.abap");
}

async function testMutant(
  transpiler: ProjectTranspiler,
  runner: TestRunner,
  file: SourceFile,
  mutation: Mutation,
  timeout: number,
): Promise<MutantStatus> {
  const result = transpiler.transpileWith(file.filename, applyMutation(file.source, mutation));
  if (!result.valid) {
    return "compile error";
  }
  runner.write(result.files);
  try {
    const run = await runner.run(timeout);
    return run.status === "passed" ? "survived" : run.status === "failed" ? "killed" : "timeout";
  } finally {
    const changed = new Set(result.files.map((generated) => generated.path));
    runner.write(transpiler.files.filter((original) => changed.has(original.path)));
  }
}

function score(mutants: readonly MutantResult[]): number | undefined {
  const count = (...statuses: MutantStatus[]) => mutants.filter((mutant) => statuses.includes(mutant.status)).length;
  const detected = count("killed", "timeout");
  const valid = detected + count("survived");
  return valid === 0 ? undefined : detected / valid;
}

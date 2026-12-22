#!/usr/bin/env node
import { runMutationTesting } from "./engine.ts";

const projectFolder = process.argv[2] ?? ".";

try {
  const { mutants, score } = await runMutationTesting(projectFolder);
  for (const mutant of mutants) {
    console.log(
      `${mutant.status.padEnd(13)} ${mutant.filename}:${mutant.row}:${mutant.column}  ${mutant.original} to ${mutant.replacement}`,
    );
  }
  const survived = mutants.filter((mutant) => mutant.status === "survived").length;
  console.log(`\n${mutants.length} mutants, ${survived} survived, score ${score === undefined ? "n/a" : `${Math.round(score * 100)}%`}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

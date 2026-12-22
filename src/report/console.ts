import type { MutantStatus, MutationReport } from "../engine.ts";
import { belowThreshold, countText, percent } from "./text.ts";

/** One character for each mutant while the run is going on. */
export const PROGRESS: Record<MutantStatus, string> = {
  killed: ".",
  timeout: "T",
  survived: "S",
  "compile error": "-",
};

export function consoleReport(report: MutationReport, threshold: number | undefined): string {
  if (report.mutants.length === 0) {
    return "No mutants: there is no changed ABAP code to mutate, or none that a mutator applies to.";
  }
  const survivors = report.mutants.filter((mutant) => mutant.status === "survived");
  const lines: string[] = [];
  if (survivors.length > 0) {
    lines.push("Survived, no test noticed these changes:", "");
    for (const mutant of survivors) {
      lines.push(`${mutant.file}:${mutant.row}`, `  - ${mutant.lineBefore.trim()}`, `  + ${mutant.lineAfter.trim()}`, "");
    }
  }
  lines.push(countText(report));
  if (report.score !== undefined) {
    lines.push(`Score: ${percent(report.score)}`);
  }
  if (belowThreshold(report, threshold)) {
    lines.push(`The score is below the threshold of ${threshold}%.`);
  }
  return lines.join("\n");
}

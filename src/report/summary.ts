import type { MutationReport } from "../engine.ts";
import { belowThreshold, countText, percent } from "./text.ts";

/** The report as Markdown, for the summary page of a GitHub Actions job. */
export function markdownSummary(report: MutationReport, threshold: number | undefined): string {
  if (report.mutants.length === 0) {
    return "## Mutation testing\n\nNo changed ABAP code to mutate.\n";
  }
  const score = report.score === undefined ? "no score" : percent(report.score);
  const lines = [`## Mutation testing: ${score}`, "", countText(report)];
  if (belowThreshold(report, threshold)) {
    lines.push("", `**The score is below the threshold of ${threshold}%.**`);
  }
  const survivors = report.mutants.filter((mutant) => mutant.status === "survived");
  if (survivors.length > 0) {
    lines.push("", "### Survived", "", "No test noticed these changes:");
    for (const mutant of survivors) {
      lines.push(
        "",
        `\`${mutant.file}\`, line ${mutant.row}`,
        "",
        "````diff",
        `- ${mutant.lineBefore.trim()}`,
        `+ ${mutant.lineAfter.trim()}`,
        "````",
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

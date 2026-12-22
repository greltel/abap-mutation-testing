import type { MutationReport } from "../engine.ts";
import { type Score, scoreOf } from "../score.ts";
import { countText, icon, ISSUES, LEGEND, NOTHING_TO_DO, percent, problems, survivingCode, thresholdText, UNSTABLE } from "./common.ts";

/** With more surviving places than this the reader opens the classes one by one. */
const MAXIMUM_OPEN = 10;

/** The report as Markdown, for the summary page of a GitHub Actions job. */
export function markdownSummary(
  { tests, mutants, stable }: MutationReport,
  threshold: number | undefined,
  linkTo: (file: string, row: number) => string | undefined,
): string {
  if (mutants.length === 0) {
    return `## ⚪ Mutation testing\n\n${NOTHING_TO_DO}\n`;
  }
  const score = scoreOf(mutants);
  const verdict = thresholdText(score, threshold);
  const classes = [...Map.groupBy(mutants, ({ className }) => className)]
    .map(([name, all]): [string, Score] => [name, scoreOf(all)])
    .sort(([, a], [, b]) => (a.share ?? 2) - (b.share ?? 2));
  const lines = [
    `## ${icon(score)} Mutation testing: ${percent(score)}`,
    "",
    `**${countText(score)}**, with ${tests} unit tests.`,
    ...(verdict === undefined ? [] : ["", `**${verdict}**`]),
    ...(stable ? [] : ["", `**${UNSTABLE}**`]),
    "",
    "| | Class | Score | Detected | Survived |",
    "| --- | --- | --- | --- | --- |",
    ...classes.map(
      ([name, of]) =>
        `| ${icon(of)} | \`${name}\` | ${percent(of)} | ${of.detected}/${of.detected + of.survived} | ${of.survived || ""} |`,
    ),
    "",
    LEGEND.join(" &nbsp; "),
  ];

  const surviving = survivingCode(mutants);
  if (surviving.length > 0) {
    lines.push("", "### Changes that no test noticed", "", "Every `+` line is one change. All unit tests still passed with it.");
    for (const [name] of classes) {
      const ofClass = surviving.filter(({ className }) => className === name);
      if (ofClass.length === 0) {
        continue;
      }
      const count = ofClass.flatMap(({ after }) => after).length;
      const open = surviving.length <= MAXIMUM_OPEN ? " open" : "";
      lines.push("", `<details${open}><summary><code>${name}</code>: ${count} survived</summary>`);
      for (const { file, row, before, after } of ofClass) {
        const link = linkTo(file, row);
        const place = `\`${file}:${row}\``;
        lines.push("", link === undefined ? place : `[${place}](${link})`);
        lines.push("", "````diff", `- ${before}`, ...after.map((line) => `+ ${line}`), "````");
      }
      lines.push("", "</details>");
    }
  }

  const untestable = problems(mutants);
  if (untestable.length > 0) {
    lines.push("", `<details><summary>${untestable.length} could not be tested</summary>`, "");
    lines.push(`Please [report it](${ISSUES}).`, "", "````text", ...untestable, "````", "", "</details>");
  }
  return `${lines.join("\n")}\n`;
}

export function markdownProblem(message: string): string {
  return `## 🔴 Mutation testing could not run\n\n\`\`\`\`text\n${message}\n\`\`\`\`\n`;
}

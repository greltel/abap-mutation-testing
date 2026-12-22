import type { MutantResult, MutationReport } from "../engine.ts";
import { type Score, scoreOf } from "../score.ts";
import {
  amount,
  changedLines,
  countOf,
  icon,
  LEGEND,
  percent,
  problems,
  REPOSITORY,
  scopeTexts,
  type SurvivingCode,
  survivingCode,
  thresholdText,
  UNSTABLE,
} from "./common.ts";

type LinkTo = (file: string, row: number) => string | undefined;

/** With more places than this the reader opens the classes one by one. */
const MAXIMUM_OPEN = 10;

const HOW_IT_WORKS = `[How it works](${REPOSITORY}#readme)`;

/**
 * The report as Markdown, for the summary page of a GitHub Actions job.
 * It is written for somebody who has never heard of mutation testing: what was done, what to do now, and only then the details.
 */
export function markdownSummary(report: MutationReport, threshold: number | undefined, linkTo: LinkTo): string {
  const { mutants, stable } = report;
  if (mutants.length === 0) {
    return paragraphs("## ⚪ Mutation testing", ...scopeTexts(report, code), HOW_IT_WORKS);
  }
  const score = scoreOf(mutants);
  const classes = [...Map.groupBy(mutants, ({ className }) => className)]
    .map(([name, all]): ClassScore => ({ name, score: scoreOf(all) }))
    .sort((a, b) => (a.score.share ?? 2) - (b.score.share ?? 2));
  // Apart from the others, so a class that nobody wrote tests for does not hide one with a gap in its tests
  const isUntested = ({ name, score: { share } }: ClassScore) => share === 0 && report.withoutTestClass.includes(name);
  const untested = classes.filter(isUntested);
  const tested = classes.filter((one) => !isUntested(one));
  const places = survivingCode(mutants);

  return paragraphs(
    `## ${icon(score)} Mutation score: ${percent(score)}`,
    introduction(report, score),
    bold(thresholdText(score, threshold)),
    stable ? undefined : bold(UNSTABLE),
    ...(tested.length > 0 ? [table(tested), LEGEND.join(" &nbsp; ")] : []),
    ...scopeTexts(report, code),
    ...(places.length > 0 ? [WHAT_TO_DO] : []),
    ...tested.map(({ name }) => classDetails(name, places, linkTo)),
    untestedClasses(untested, places, linkTo),
    untestable(mutants),
  );
}

export function markdownProblem(message: string): string {
  return paragraphs("## 🔴 Mutation testing could not run", codeBlock("text", [message]), HOW_IT_WORKS);
}

interface ClassScore {
  name: string;
  score: Score;
}

const WHAT_TO_DO = `### Changes that no test noticed

Each \`+\` line replaced the \`-\` line on its own, and all unit tests still passed. **Would that be a bug?** Then add a test that fails with it. If the result stays the same, ignore it.`;

function introduction({ tests, mutants }: MutationReport, { detected, survived, untestable }: Score): string {
  const made = `This tool made ${amount(mutants.length, "small change", "small changes")} to your ABAP code, one at a time, and ran your ${amount(tests, "unit test", "unit tests")} after each.`;
  const failed = untestable === 0 ? "" : ` ${untestable} could not be tested.`;
  return `${made} **The tests noticed ${detected} and missed ${survived}.**${failed} ${HOW_IT_WORKS}`;
}

function table(classes: readonly ClassScore[]): string {
  const rows = classes.map(({ name, score }) => {
    const { detected, survived } = score;
    return `| ${icon(score)} | ${code(name)} | ${percent(score)} | ${survived} of ${detected + survived} |`;
  });
  return ["| Result | Class | Score | Missed |", "| --- | --- | --- | --- |", ...rows].join("\n");
}

function classDetails(name: string, places: readonly SurvivingCode[], linkTo: LinkTo): string | undefined {
  const ofClass = places.filter(({ className }) => className === name);
  if (ofClass.length === 0) {
    return undefined;
  }
  return details(`<code>${name}</code>: ${missed(ofClass)}`, places.length <= MAXIMUM_OPEN, ofClass.map((one) => place(one, linkTo)));
}

function untestedClasses(classes: readonly ClassScore[], places: readonly SurvivingCode[], linkTo: LinkTo): string | undefined {
  if (classes.length === 0) {
    return undefined;
  }
  const names = new Set(classes.map(({ name }) => name));
  const ofClasses = places.filter(({ className }) => names.has(className));
  const title = `🔴 ${amount(classes.length, "class", "classes")} without a test class: ${missed(ofClasses)}`;
  return details(title, false, [classes.map(({ name }) => code(name)).join(", "), ...ofClasses.map((one) => place(one, linkTo))]);
}

function untestable(mutants: readonly MutantResult[]): string | undefined {
  const lines = problems(mutants);
  return lines.length === 0
    ? undefined
    : details(`${lines.length} could not be tested`, false, [`Please [report it](${REPOSITORY}/issues).`, codeBlock("text", lines)]);
}

function missed(places: readonly SurvivingCode[]): string {
  return `${places.reduce((sum, one) => sum + countOf(one), 0)} missed`;
}

function place(surviving: SurvivingCode, linkTo: LinkTo): string {
  const { file, row, before, hints } = surviving;
  const link = linkTo(file, row);
  const name = code(`${file}:${row}`);
  return [
    link === undefined ? name : `[${name}](${link})`,
    codeBlock("diff", [`- ${before}`, ...changedLines(surviving).map((line) => `+ ${line}`)]),
    ...hints.map((hint) => hint.replace(/^(\S+) and (\S+)/, "`$1` and `$2`")),
  ].join("\n\n");
}

/** Four backticks, because ABAP code can have some itself. */
function codeBlock(language: string, lines: readonly string[]): string {
  return [`\`\`\`\`${language}`, ...lines, "````"].join("\n");
}

function details(title: string, open: boolean, content: readonly string[]): string {
  return [`<details${open ? " open" : ""}><summary>${title}</summary>`, ...content, "</details>"].join("\n\n");
}

function code(text: string): string {
  return `\`${text}\``;
}

function bold(text: string | undefined): string | undefined {
  return text === undefined ? undefined : `**${text}**`;
}

function paragraphs(...texts: (string | undefined)[]): string {
  return `${texts.filter((text) => text !== undefined).join("\n\n")}\n`;
}

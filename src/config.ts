import fs from "node:fs";
import path from "node:path";
import type { TranspilerOptions } from "./transpile.ts";

export const CONFIG_FILENAME = "abap_transpile.json";

/** A library the project depends on: an existing folder, or a git repository to fetch. */
export interface Library {
  url?: string;
  /** Commit, tag or branch, by default the default branch. */
  ref?: string;
  /** Relative to the project folder. */
  folder?: string;
}

export interface ProjectConfig {
  inputFolders: string[];
  libs: Library[];
  options: TranspilerOptions;
}

/** Reads the abap_transpile.json of a project, the same file abap_transpile uses. */
export function readConfig(projectFolder: string): ProjectConfig {
  const filename = path.join(projectFolder, CONFIG_FILENAME);
  if (!fs.existsSync(filename)) {
    throw new Error(`${CONFIG_FILENAME} not found in ${projectFolder}`);
  }
  const json = JSON.parse(fs.readFileSync(filename, "utf8"));
  if (json.input_folder === undefined) {
    throw new Error(`input_folder is missing in ${filename}`);
  }
  rejectUnsupported(json);
  return {
    inputFolders: [json.input_folder].flat(),
    libs: (json.libs ?? []).map(({ url, ref, folder }: Library) => ({ url, ref, folder })),
    options: json.options ?? {},
  };
}

/** Ignoring one of these silently would run other tests than the project's own unit test run does. */
function rejectUnsupported(json: any): void {
  const checks: [name: string, isUsed: boolean][] = [
    ["input_filter", json.input_filter?.length > 0],
    ["exclude_filter", json.exclude_filter?.length > 0],
    ["options.setup", json.options?.setup !== undefined],
    ["more than one entry in libs", json.libs?.length > 1],
    ["libs[].files", json.libs?.some((lib: any) => lib.files !== undefined)],
    ["libs[].exclude_filter", json.libs?.some((lib: any) => lib.exclude_filter?.length > 0)],
  ];
  const used = checks.filter(([, isUsed]) => isUsed).map(([name]) => name);
  if (used.length > 0) {
    throw new Error(`Not supported yet in ${CONFIG_FILENAME}: ${used.join(", ")}`);
  }
}

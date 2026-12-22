import fs from "node:fs";
import path from "node:path";
import { UserError } from "./errors.ts";
import type { TranspilerOptions } from "./transpile.ts";

export const CONFIG_FILENAME = "abap_transpile.json";

/** A library the project depends on: an existing folder, or else a git repository to fetch. */
export interface Library {
  url?: string;
  /** Commit, tag or branch, by default the default branch. */
  ref?: string;
  /** Relative to the project folder. */
  folder?: string;
  /** Glob patterns, relative to the library. */
  files: string[];
  excludeFilter: RegExp[];
}

export interface ProjectConfig {
  /** Folders or glob patterns, relative to the project folder. */
  inputFolders: string[];
  /** A file must match one of these, unless there are none. */
  inputFilter: RegExp[];
  excludeFilter: RegExp[];
  /** The options refer to files relative to this folder. */
  outputFolder: string;
  libs: Library[];
  skipDuplicateDependencies: boolean;
  options: TranspilerOptions;
}

/** The parts of abap_transpile.json that matter here. */
interface ConfigFile {
  input_folder?: string | string[];
  input_filter?: string[];
  exclude_filter?: string[];
  output_folder?: string;
  libs?: { url?: string; ref?: string; folder?: string; files?: string | string[]; exclude_filter?: string[] }[];
  skip_duplicate_dependencies?: boolean;
  options?: TranspilerOptions;
}

/** Reads the abap_transpile.json of a project. Every setting means the same as for abap_transpile. */
export function readConfig(projectFolder: string, configFile = CONFIG_FILENAME): ProjectConfig {
  const filename = path.resolve(projectFolder, configFile);
  const json = parse(filename);
  if (json.input_folder === undefined) {
    throw new UserError(`input_folder is missing in ${filename}`);
  }
  return {
    inputFolders: [json.input_folder].flat(),
    inputFilter: patterns(json.input_filter),
    excludeFilter: patterns(json.exclude_filter),
    outputFolder: json.output_folder ?? "output",
    libs: (json.libs ?? []).map(({ url, ref, folder, files, exclude_filter }) => ({
      ...(url && { url }),
      ...(ref && { ref }),
      ...(folder && { folder }),
      files: files ? [files].flat() : ["/src/**"],
      excludeFilter: patterns(exclude_filter),
    })),
    skipDuplicateDependencies: json.skip_duplicate_dependencies === true,
    options: json.options ?? {},
  };
}

function parse(filename: string): ConfigFile {
  let content: string;
  try {
    content = fs.readFileSync(filename, "utf8");
  } catch {
    throw new UserError(
      `${filename} not found.\n` +
        "Mutation testing needs a repository whose ABAP Unit tests already run off-stack with abap_transpile.",
    );
  }
  try {
    return JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new UserError(`${filename} is not valid JSON: ${(error as Error).message}`);
  }
}

function patterns(filters: string[] = []): RegExp[] {
  return filters.map((filter) => new RegExp(filter, "i"));
}

import fs from "node:fs";
import path from "node:path";
import { type IRegistry, MemoryFile, Registry } from "@abaplint/core";
import type { ProjectConfig } from "./config.ts";
import { UserError } from "./errors.ts";
import { resolveLibrary } from "./libs.ts";

export interface SourceFile {
  /** Name without folder, this is how abaplint and the transpiler identify a file. */
  filename: string;
  /** Absolute path. */
  path: string;
  source: string;
}

/** Reads the files of the project itself, without its libraries. */
export function readProjectFiles(projectFolder: string, config: ProjectConfig): SourceFile[] {
  const files = inputFiles(projectFolder, config).filter((file) => passesFilters(file, config)).map(readFile);
  if (files.length === 0) {
    throw new UserError(`No files found in input_folder: ${config.inputFolders.join(", ")}`);
  }
  return files;
}

/** Absolute paths of the files that input_filter or exclude_filter leave out. */
export function filesLeftOut(projectFolder: string, config: ProjectConfig): string[] {
  return inputFiles(projectFolder, config).filter((file) => !passesFilters(file, config));
}

function inputFiles(projectFolder: string, config: ProjectConfig): string[] {
  return config.inputFolders.flatMap((folder) => findFiles(projectFolder, `${folder}/**`));
}

function passesFilters(file: string, { inputFilter, excludeFilter }: ProjectConfig): boolean {
  return (inputFilter.length === 0 || matchesAny(file, inputFilter)) && !matchesAny(file, excludeFilter);
}

/** Builds the abaplint registry from the files of the project and its libraries. */
export function buildRegistry(
  files: readonly SourceFile[],
  projectFolder: string,
  config: ProjectConfig,
  cacheFolder: string,
): IRegistry {
  const registry = new Registry();
  const owners = new Map<string, number>();
  config.libs.forEach((library, index) => {
    const folder = resolveLibrary(library, projectFolder, cacheFolder);
    const paths = new Set(library.files.flatMap((pattern) => findFiles(folder, pattern)));
    for (const file of [...paths].filter((name) => !matchesAny(name, library.excludeFilter)).map(readFile)) {
      const memory = new MemoryFile(file.filename, file.source);
      const key = `${memory.getObjectType()}:${memory.getObjectName()}`.toUpperCase();
      const owner = owners.get(key) ?? index;
      // Every abapGit repository has a package.devc.xml, that is not a conflict
      if (owner !== index && key !== "DEVC:PACKAGE") {
        if (!config.skipDuplicateDependencies) {
          throw new UserError(`${key} is in more than one library, set skip_duplicate_dependencies to use the first`);
        }
        continue;
      }
      owners.set(key, index);
      registry.addDependency(memory);
    }
  });
  // Libraries first: an object of the project then replaces the library object of the same name
  for (const file of files) {
    registry.addFile(new MemoryFile(file.filename, file.source));
  }
  return registry;
}

/** Absolute paths of the files that match a glob pattern, sorted, so every machine gives the same order. */
function findFiles(folder: string, pattern: string): string[] {
  return fs
    .globSync(pattern.replaceAll("\\", "/").replace(/^\/+/, ""), { cwd: folder, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.resolve(folder, entry.parentPath, entry.name))
    .sort();
}

/** abap_transpile compares its filters with the absolute path, with forward slashes. */
function matchesAny(file: string, filters: readonly RegExp[]): boolean {
  const name = file.replaceAll("\\", "/");
  return filters.some((filter) => filter.test(name));
}

function readFile(file: string): SourceFile {
  const filename = path.basename(file);
  // Web and MIME repository objects are binary, latin1 keeps every byte
  const encoding = /\.(w3mi|smim)\.data\./i.test(filename) ? "latin1" : "utf8";
  return { filename, path: file, source: fs.readFileSync(file, encoding) };
}

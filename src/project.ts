import fs from "node:fs";
import path from "node:path";
import { type IRegistry, MemoryFile, Registry } from "@abaplint/core";
import type { ProjectConfig } from "./config.ts";
import { resolveLibrary } from "./libs.ts";

export interface SourceFile {
  /** Name without folder, this is how abaplint and the transpiler identify a file. */
  filename: string;
  path: string;
  source: string;
}

export interface Project {
  registry: IRegistry;
  /** The files of the project itself, without its libraries. */
  files: SourceFile[];
}

/** Reads the project and its libraries into memory. */
export function loadProject(projectFolder: string, config: ProjectConfig, cacheFolder: string): Project {
  const registry = new Registry();
  for (const library of config.libs) {
    const folder = resolveLibrary(library, projectFolder, cacheFolder);
    for (const file of readFiles(path.join(folder, "src"))) {
      registry.addDependency(new MemoryFile(file.filename, file.source));
    }
  }
  // Libraries first: an object of the project then replaces the library object of the same name
  const files = config.inputFolders.flatMap((folder) => readFiles(path.join(projectFolder, folder)));
  for (const file of files) {
    registry.addFile(new MemoryFile(file.filename, file.source));
  }
  return { registry, files };
}

/** All files below the folder, sorted, so every run and every machine gives the same order. */
function readFiles(folder: string): SourceFile[] {
  return fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
    .map((file) => ({ filename: path.basename(file), path: file, source: fs.readFileSync(file, encodingOf(file)) }));
}

/** Web and MIME repository objects are binary, latin1 keeps every byte. */
function encodingOf(file: string): BufferEncoding {
  return /\.(w3mi|smim)\.data\./i.test(path.basename(file)) ? "latin1" : "utf8";
}

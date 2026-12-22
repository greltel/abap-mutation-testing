import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { Library } from "./config.ts";
import { UserError } from "./errors.ts";

type LibrarySource = Pick<Library, "url" | "ref" | "folder">;

/**
 * Returns the local folder of a library, and fetches it into the cache folder if needed.
 * Only a library pinned to a full commit id is reused from the cache, a branch or tag can move.
 */
export function resolveLibrary(library: LibrarySource, projectFolder: string, cacheFolder: string): string {
  if (library.folder !== undefined) {
    // join, not resolve: abap_transpile also reads "/deps" as a folder of the project
    const folder = path.join(projectFolder, library.folder);
    if (fs.existsSync(folder)) {
      return folder;
    }
  }
  if (library.url === undefined) {
    throw new UserError(`Library folder not found: ${library.folder}\nIf npm installs it, run npm ci first.`);
  }
  const ref = library.ref ?? "HEAD";
  if (ref.startsWith("-")) {
    throw new UserError(`Invalid library ref: ${ref}`);
  }
  const target = path.join(cacheFolder, `${path.basename(library.url, ".git")}@${ref.replaceAll("/", "_")}`);
  if (!/^[0-9a-f]{40}$/i.test(ref)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
  if (!fs.existsSync(target)) {
    fetchInto(target, library.url, ref);
  }
  return target;
}

/** Fetches next to the target and renames at the end, so the cache never holds half a library. */
function fetchInto(target: string, url: string, ref: string): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temporary = fs.mkdtempSync(`${target}-`);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: temporary, stdio: ["ignore", "ignore", "pipe"] });
  try {
    git("init", "--quiet");
    git("fetch", "--quiet", "--depth", "1", "--", url, ref);
    git("checkout", "--quiet", "--detach", "FETCH_HEAD");
    fs.renameSync(temporary, target);
  } catch (error) {
    fs.rmSync(temporary, { recursive: true, force: true });
    // Another process may have put the same commit there in the meantime
    if (!fs.existsSync(target)) {
      throw new UserError(`Could not fetch library ${url} at ${ref}: ${(error as Error).message}`);
    }
  }
}

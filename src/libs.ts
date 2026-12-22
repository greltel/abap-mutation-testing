import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { Library } from "./config.ts";

/**
 * Returns the local folder of a library, and fetches it into the cache folder if needed.
 * Only a library pinned to a full commit id is reused from the cache, a branch or tag can move.
 */
export function resolveLibrary(library: Library, projectFolder: string, cacheFolder: string): string {
  if (library.folder !== undefined) {
    const folder = path.resolve(projectFolder, library.folder);
    if (fs.existsSync(folder)) {
      return folder;
    }
  }
  if (!library.url) {
    throw new Error(`Library folder not found and no url given: ${library.folder}`);
  }
  const ref = library.ref || "HEAD";
  if (ref.startsWith("-")) {
    throw new Error(`Invalid library ref: ${ref}`);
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
      throw new Error(`Could not fetch library ${url} at ${ref}: ${(error as Error).message}`, { cause: error });
    }
  }
}

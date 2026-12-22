import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { UserError } from "./errors.ts";

/** The changed files, by absolute path, with the rows that are new or changed in each. */
export type Changes = ReadonlyMap<string, ReadonlySet<number> | "all">;

/** The commit where the current branch left the given branch, tag or commit. */
export function mergeBase(folder: string, ref: string): string {
  try {
    return git(folder, "merge-base", "--end-of-options", ref, "HEAD").trim();
  } catch {
    throw new UserError(
      `Cannot compare with "${ref}". Is it a branch, tag or commit of this repository?\n` +
        "In GitHub Actions the history must be there, set fetch-depth: 0 for actions/checkout.",
    );
  }
}

/**
 * The commit a pull request is compared with in GitHub Actions.
 * Also works when actions/checkout fetched only one commit, as it does by default.
 */
export function pullRequestBase(folder: string, targetBranch: string, mergeCommit: string | undefined): string {
  if (git(folder, "rev-parse", "HEAD").trim() === mergeCommit) {
    // GitHub checks out the merge of the pull request into the target branch, its first parent is the target branch.
    // In a shallow clone git hides the parents, but the commit itself still names them.
    const parent = /^parent ([0-9a-f]+)$/m.exec(git(folder, "cat-file", "-p", "HEAD"))?.[1];
    if (parent !== undefined) {
      if (!hasCommit(folder, parent)) {
        git(folder, "fetch", "--quiet", "--depth=1", "origin", parent);
      }
      return parent;
    }
  }
  // The workflow checked out something else, for example the head of the pull request
  if (git(folder, "rev-parse", "--is-shallow-repository").trim() === "true") {
    git(folder, "fetch", "--quiet", "--unshallow", "origin");
  }
  git(folder, "fetch", "--quiet", "origin", targetBranch);
  return mergeBase(folder, "FETCH_HEAD");
}

/** Compares the files on disk with a commit. */
export function changesSince(folder: string, commit: string): Changes {
  const root = git(folder, "rev-parse", "--show-toplevel").trim();
  const absolute = (file: string) => fs.realpathSync(path.join(root, file));
  const changes = new Map<string, Set<number> | "all">();

  const diff = git(
    root,
    ...["-c", "core.quotePath=false", "diff", "--unified=0", "--no-color", "--no-ext-diff"],
    ...["--src-prefix=a/", "--dst-prefix=b/", "--diff-filter=d", "--end-of-options", commit],
  );
  let rows = new Set<number>();
  for (const line of diff.split("\n")) {
    const file = /^\+\+\+ b\/(.*?)\t?$/.exec(line)?.[1];
    if (file !== undefined) {
      rows = new Set();
      changes.set(absolute(file), rows);
    }
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk !== null) {
      const start = Number(hunk[1]);
      const count = Number(hunk[2] ?? 1);
      for (let row = start; row < start + count; row++) {
        rows.add(row);
      }
    }
  }

  const untracked = git(root, "ls-files", "--others", "--exclude-standard", "-z").split("\0").filter(Boolean);
  for (const file of untracked) {
    changes.set(absolute(file), "all");
  }
  return changes;
}

function hasCommit(folder: string, commit: string): boolean {
  try {
    git(folder, "cat-file", "-e", `${commit}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

function git(folder: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd: folder,
    encoding: "utf8",
    maxBuffer: 1_000_000_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

import assert from "node:assert/strict";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { changesSince, mergeBase, pullRequestBase } from "../src/diff.ts";
import { commitAll, git, temporaryFolder, writeFiles } from "./helpers.ts";

const lines = (...content: string[]) => `${content.join("\n")}\n`;

function repository(t: TestContext, files: Record<string, string>) {
  const folder = temporaryFolder(t, files);
  git(folder, "init", "--quiet");
  return { folder, first: commitAll(folder, "first") };
}

/** File names relative to the folder, with their rows. */
function changedRows(folder: string, commit: string) {
  return Object.fromEntries(
    [...changesSince(folder, commit)].map(([file, rows]) => [
      path.relative(folder, file).replaceAll("\\", "/"),
      rows === "all" ? rows : [...rows],
    ]),
  );
}

test("finds changed and new rows, committed or not", (t) => {
  const { folder, first } = repository(t, { "src/a.abap": lines("1", "2", "3", "4"), "src/b.abap": lines("1") });
  writeFiles(folder, { "src/a.abap": lines("1", "two", "3", "4", "5", "6") });
  commitAll(folder, "second");
  writeFiles(folder, { "src/b.abap": lines("one") });
  assert.deepEqual(changedRows(folder, first), { "src/a.abap": [2, 5, 6], "src/b.abap": [1] });
});

test("a removed row changes the file, but leaves no row to mutate", (t) => {
  const { folder, first } = repository(t, { "a.abap": lines("1", "2", "3"), "deleted.abap": lines("1") });
  writeFiles(folder, { "a.abap": lines("1", "3") });
  git(folder, "rm", "--quiet", "deleted.abap");
  assert.deepEqual(changedRows(folder, first), { "a.abap": [] });
});

test("a file that git does not know yet is new as a whole", (t) => {
  const { folder, first } = repository(t, { ".gitignore": "ignored.abap\n" });
  writeFiles(folder, { "new.abap": lines("1"), "ignored.abap": lines("1") });
  assert.deepEqual(changedRows(folder, first), { "new.abap": "all" });
});

test("only the changed rows of a renamed file count, and names keep their special characters", (t) => {
  const content = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`);
  const { folder, first } = repository(t, { "old name.abap": lines(...content) });
  git(folder, "mv", "old name.abap", "#dmo#ελ.abap");
  writeFiles(folder, { "#dmo#ελ.abap": lines(...content.with(4, "changed")) });
  git(folder, "add", "--all");
  assert.deepEqual(changedRows(folder, first), { "#dmo#ελ.abap": [5] });
});

test("a project in a subfolder of the repository works too", (t) => {
  const { folder, first } = repository(t, { "project/src/a.abap": lines("1") });
  writeFiles(folder, { "project/src/a.abap": lines("one") });
  assert.deepEqual(changedRows(path.join(folder, "project"), first), { "src/a.abap": [1] });
});

test("mergeBase ignores what happened on the other branch", (t) => {
  const { folder, first } = repository(t, { "a.abap": lines("1") });
  git(folder, "switch", "--quiet", "--create", "feature");
  writeFiles(folder, { "b.abap": lines("1") });
  commitAll(folder, "feature");
  git(folder, "switch", "--quiet", "main");
  writeFiles(folder, { "a.abap": lines("one") });
  commitAll(folder, "main moves on");
  git(folder, "switch", "--quiet", "feature");
  assert.equal(mergeBase(folder, "main"), first);
  assert.throws(() => mergeBase(folder, "missing"), /Cannot compare with "missing"/);
  assert.throws(() => mergeBase(folder, "--all"), /Cannot compare with "--all"/);
});

/** A repository on the server with a pull request, whose target branch has moved on in the meantime. */
function pullRequest(t: TestContext) {
  const { folder: server } = repository(t, { "a.abap": lines("1", "2", "3"), "b.abap": lines("1") });
  git(server, "switch", "--quiet", "--create", "feature");
  writeFiles(server, { "a.abap": lines("1", "two", "3") });
  commitAll(server, "feature");
  writeFiles(server, { "a.abap": lines("1", "two", "three") });
  const head = commitAll(server, "more of the feature");
  git(server, "switch", "--quiet", "main");
  writeFiles(server, { "b.abap": lines("one") });
  const target = commitAll(server, "main moves on");
  git(server, "switch", "--quiet", "--detach");
  git(server, "merge", "--quiet", "--no-ff", "--message", "merge", "feature");
  return { server, head, target, merge: git(server, "rev-parse", "HEAD") };
}

/** What actions/checkout does by default: only the one commit, without history. */
function checkout(t: TestContext, server: string, commit: string): string {
  const folder = temporaryFolder(t);
  git(folder, "init", "--quiet");
  git(folder, "remote", "add", "origin", `file://${server}`);
  git(folder, "fetch", "--quiet", "--depth=1", "origin", commit);
  git(folder, "checkout", "--quiet", "--detach", "FETCH_HEAD");
  return folder;
}

test("a pull request is compared with its target branch, without the history", (t) => {
  const { server, merge, target } = pullRequest(t);
  const folder = checkout(t, server, merge);
  const base = pullRequestBase(folder, "main", merge);
  assert.equal(base, target);
  assert.deepEqual(changedRows(folder, base), { "a.abap": [2, 3] });
});

test("a workflow may also check out the head of the pull request", (t) => {
  const { server, head, merge } = pullRequest(t);
  const folder = checkout(t, server, head);
  assert.deepEqual(changedRows(folder, pullRequestBase(folder, "main", merge)), { "a.abap": [2, 3] });
});

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { resolveLibrary } from "../src/libs.ts";
import { commitAll, git, temporaryFolder, writeFiles } from "./helpers.ts";

/** A local git repository that stands in for a library on GitHub. */
function repository(t: TestContext) {
  const url = path.join(temporaryFolder(t), "library");
  fs.mkdirSync(url);
  git(url, "init", "--quiet");
  const commit = (content: string): string => {
    writeFiles(url, { "file.txt": content });
    return commitAll(url, content);
  };
  return { url, commit };
}

const contentOf = (folder: string) => fs.readFileSync(path.join(folder, "file.txt"), "utf8");

test("a pinned commit is fetched once and then reused", (t) => {
  const { url, commit } = repository(t);
  const ref = commit("first");
  commit("second");
  const cache = temporaryFolder(t);

  assert.equal(contentOf(resolveLibrary({ url, ref }, ".", cache)), "first");
  fs.rmSync(url, { recursive: true });
  assert.equal(contentOf(resolveLibrary({ url, ref }, ".", cache)), "first");
});

test("a branch is fetched again, because it can move", (t) => {
  const { url, commit } = repository(t);
  const cache = temporaryFolder(t);

  commit("first");
  assert.equal(contentOf(resolveLibrary({ url, ref: "main" }, ".", cache)), "first");
  commit("second");
  assert.equal(contentOf(resolveLibrary({ url, ref: "main" }, ".", cache)), "second");
  assert.equal(contentOf(resolveLibrary({ url }, ".", cache)), "second");
});

test("an existing local folder is used instead of the url", (t) => {
  const project = temporaryFolder(t, { "lib/file.txt": "local" });
  for (const folder of ["lib", "./lib", "/lib"]) {
    assert.equal(resolveLibrary({ folder, url: "unused" }, project, "unused"), path.join(project, "lib"));
  }
});

test("a library that cannot be fetched is an error and leaves nothing behind", (t) => {
  const { url, commit } = repository(t);
  commit("first");
  const cache = temporaryFolder(t);

  assert.throws(() => resolveLibrary({ url, ref: "missing" }, ".", cache), /Could not fetch library/);
  assert.deepEqual(fs.readdirSync(cache), []);
  assert.throws(() => resolveLibrary({ url, ref: "--upload-pack=x" }, ".", cache), /Invalid library ref/);
  assert.throws(() => resolveLibrary({ folder: "missing" }, ".", cache), /Library folder not found/);
});

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { temporaryFolder } from "./helpers.ts";

const CLI = path.resolve(import.meta.dirname, "..", "src", "cli.ts");

test("an error gives a readable message and exit code 1", (t) => {
  const result = spawnSync(process.execPath, [CLI, temporaryFolder(t)], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^abap_transpile\.json not found in .*\n$/);
});

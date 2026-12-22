import assert from "node:assert/strict";
import fs from "node:fs";
import { test, type TestContext } from "node:test";
import { TestRunner } from "../src/runner.ts";
import { temporaryFolder } from "./helpers.ts";

function runScript(t: TestContext, code: string, timeout = 10_000) {
  const folder = temporaryFolder(t);
  const runner = new TestRunner(`${folder}/out`, folder);
  runner.write([{ path: "index.mjs", code }]);
  return runner.run(timeout);
}

test("exit code 0 means the tests passed", async (t) => {
  const run = await runScript(t, "console.log('fine')");
  assert.equal(run.status, "passed");
  assert.match(run.output, /fine/);
});

test("any other exit code means a test failed", async (t) => {
  const run = await runScript(t, "console.error('broken'); process.exitCode = 1");
  assert.equal(run.status, "failed");
  assert.match(run.output, /broken/);
});

test("an endless loop is stopped at the time limit", async (t) => {
  const run = await runScript(t, "while (true) {}", 500);
  assert.equal(run.status, "timeout");
  assert.ok(run.milliseconds < 5_000);
});

test("generated code finds the runtime, also in a project that has none", async (t) => {
  const folder = temporaryFolder(t);
  const code = "import runtime from '@abaplint/runtime'; console.log(typeof runtime.ABAP, import.meta.resolve('@abaplint/runtime'))";
  const runner = new TestRunner(`${folder}/out`, folder);
  runner.write([{ path: "index.mjs", code }]);
  const run = await runner.run(10_000);
  assert.match(run.output, /^function /);
  // The second start removes the link, and must not remove what it points to
  assert.equal(new TestRunner(`${folder}/out`, folder) instanceof TestRunner, true);
  assert.ok(fs.existsSync(new URL(import.meta.resolve("@abaplint/runtime"))));
});

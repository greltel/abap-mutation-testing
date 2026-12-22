import assert from "node:assert/strict";
import { test } from "node:test";
import { readConfig } from "../src/config.ts";
import { fixture, temporaryFolder } from "./helpers.ts";

test("reads the configuration of a project", () => {
  const config = readConfig(fixture("discount-gap"));
  assert.deepEqual(config.inputFolders, ["src"]);
  assert.equal(config.outputFolder, "output");
  assert.equal(config.libs[0]?.url, "https://github.com/open-abap/open-abap-core");
  assert.match(config.libs[0]?.ref ?? "", /^[0-9a-f]{40}$/);
  assert.equal(config.options.addCommonJS, true);
});

test("fills in what is not set", (t) => {
  const folder = temporaryFolder(t, { "abap_transpile.json": '{ "input_folder": "src", "libs": [{ "folder": "lib" }] }' });
  assert.deepEqual(readConfig(folder), {
    inputFolders: ["src"],
    inputFilter: [],
    excludeFilter: [],
    outputFolder: "output",
    libs: [{ folder: "lib", files: ["/src/**"], excludeFilter: [] }],
    skipDuplicateDependencies: false,
    options: {},
  });
});

test("accepts lists, filters and another file name", (t) => {
  const json = {
    input_folder: ["src", "test"],
    input_filter: ["zcl_a"],
    exclude_filter: ["zcl_b"],
    libs: [{ url: "x", files: "/a/**", exclude_filter: ["c"] }],
    skip_duplicate_dependencies: true,
  };
  const folder = temporaryFolder(t, { "test/transpile.json": `\uFEFF${JSON.stringify(json)}` });
  const config = readConfig(folder, "test/transpile.json");
  assert.deepEqual(config.inputFolders, ["src", "test"]);
  assert.deepEqual(config.inputFilter, [/zcl_a/i]);
  assert.deepEqual(config.excludeFilter, [/zcl_b/i]);
  assert.deepEqual(config.libs, [{ url: "x", files: ["/a/**"], excludeFilter: [/c/i] }]);
  assert.equal(config.skipDuplicateDependencies, true);
});

test("problems with the file are explained", (t) => {
  assert.throws(() => readConfig(temporaryFolder(t)), /abap_transpile\.json not found.*\n.*run off-stack/);
  assert.throws(() => readConfig(temporaryFolder(t, { "abap_transpile.json": "{" })), /not valid JSON/);
  assert.throws(() => readConfig(temporaryFolder(t, { "abap_transpile.json": "{}" })), /input_folder is missing/);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { readConfig } from "../src/config.ts";
import { fixture, temporaryFolder } from "./helpers.ts";

test("reads input folder, libraries and transpiler options", () => {
  const config = readConfig(fixture("discount-gap"));
  assert.deepEqual(config.inputFolders, ["src"]);
  assert.equal(config.libs[0]?.url, "https://github.com/open-abap/open-abap-core");
  assert.match(config.libs[0]?.ref ?? "", /^[0-9a-f]{40}$/);
  assert.equal(config.options.addCommonJS, true);
});

test("a missing file is an error", (t) => {
  assert.throws(() => readConfig(temporaryFolder(t)), /abap_transpile\.json not found/);
});

test("a setting that is not supported yet is an error, not ignored", (t) => {
  const unsupported = [
    { input_filter: ["zcl_a"] },
    { exclude_filter: ["zcl_a"] },
    { options: { setup: { filename: "../setup.mjs" } } },
    { libs: [{ url: "a" }, { url: "b" }] },
    { libs: [{ url: "a", files: "/src/a/**" }] },
  ];
  for (const setting of unsupported) {
    const folder = temporaryFolder(t, { "abap_transpile.json": JSON.stringify({ input_folder: "src", ...setting }) });
    assert.throws(() => readConfig(folder), /Not supported yet/, JSON.stringify(setting));
  }
});

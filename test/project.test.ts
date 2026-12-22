import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { readConfig } from "../src/config.ts";
import { buildRegistry, readProjectFiles } from "../src/project.ts";
import { temporaryFolder } from "./helpers.ts";

const intf = (name: string, comment = "") => `INTERFACE ${name} PUBLIC. "${comment}\nENDINTERFACE.`;

function load(t: TestContext, settings: object, files: Record<string, string>) {
  const folder = temporaryFolder(t, {
    ...files,
    "abap_transpile.json": JSON.stringify({ input_folder: "src", ...settings }),
  });
  const config = readConfig(folder);
  const projectFiles = readProjectFiles(folder, config);
  return {
    names: projectFiles.map((file) => file.filename),
    registry: () => buildRegistry(projectFiles, folder, config, "unused"),
  };
}

test("finds files in subfolders, in a stable order", (t) => {
  const files = { "src/zif_b.intf.abap": intf("zif_b"), "src/a/b/zif_a.intf.abap": intf("zif_a"), "zif_c.intf.abap": "" };
  assert.deepEqual(load(t, {}, files).names, ["zif_a.intf.abap", "zif_b.intf.abap"]);
});

test("input_folder can be a list or a pattern", (t) => {
  const files = { "src/zif_a.intf.abap": intf("zif_a"), "test/zif_b.intf.abap": intf("zif_b") };
  assert.deepEqual(load(t, { input_folder: ["src", "test"] }, files).names, ["zif_a.intf.abap", "zif_b.intf.abap"]);
  assert.deepEqual(load(t, { input_folder: "{src,test}" }, files).names, ["zif_a.intf.abap", "zif_b.intf.abap"]);
});

test("filters compare with the path, and ignore case", (t) => {
  const files = { "src/zif_a.intf.abap": "", "src/zif_b.intf.abap": "", "src/sub/zif_c.intf.abap": "" };
  assert.deepEqual(load(t, { input_filter: ["ZIF_A", "src/sub/"] }, files).names, ["zif_c.intf.abap", "zif_a.intf.abap"]);
  assert.deepEqual(load(t, { exclude_filter: ["zif_a", "/sub/"] }, files).names, ["zif_b.intf.abap"]);
});

test("a project without files is an error", (t) => {
  assert.throws(() => load(t, { input_folder: "source" }, {}), /No files found in input_folder: source/);
});

test("an object of the project wins over the library object of the same name", (t) => {
  const registry = load(t, { libs: [{ folder: "lib" }] }, {
    "src/zif_a.intf.abap": intf("zif_a", "project"),
    "lib/src/zif_a.intf.abap": intf("zif_a", "library"),
    "lib/src/zif_lib.intf.abap": intf("zif_lib"),
  }).registry();
  assert.match(registry.getFileByName("zif_a.intf.abap")!.getRaw(), /project/);
  assert.equal(registry.isDependency(registry.getObject("INTF", "ZIF_A")!), false);
  assert.equal(registry.isDependency(registry.getObject("INTF", "ZIF_LIB")!), true);
});

test("files and exclude_filter choose the files of a library", (t) => {
  const libs = [{ folder: "lib", files: ["/src/**/*.*", "/more/**"], exclude_filter: ["zif_c"] }];
  const registry = load(t, { libs }, {
    "src/zif_a.intf.abap": intf("zif_a"),
    "lib/src/zif_b.intf.abap": intf("zif_b"),
    "lib/src/zif_c.intf.abap": intf("zif_c"),
    "lib/more/zif_d.intf.abap": intf("zif_d"),
    "lib/test/zif_e.intf.abap": intf("zif_e"),
  }).registry();
  const names = [...registry.getObjects()].map((object) => object.getName()).sort();
  assert.deepEqual(names, ["ZIF_A", "ZIF_B", "ZIF_D"]);
});

test("the same object in two libraries is an error, or the first one wins", (t) => {
  const files = {
    "src/zif_a.intf.abap": intf("zif_a"),
    "lib1/src/zif_b.intf.abap": intf("zif_b", "first"),
    "lib2/src/zif_b.intf.abap": intf("zif_b", "second"),
    "lib1/src/package.devc.xml": "",
    "lib2/src/package.devc.xml": "",
  };
  const libs = [{ folder: "lib1" }, { folder: "lib2" }];
  assert.throws(load(t, { libs }, files).registry, /INTF:ZIF_B is in more than one library/);
  const registry = load(t, { libs, skip_duplicate_dependencies: true }, files).registry();
  assert.match(registry.getFileByName("zif_b.intf.abap")!.getRaw(), /first/);
});

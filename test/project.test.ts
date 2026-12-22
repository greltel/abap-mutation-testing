import assert from "node:assert/strict";
import { test } from "node:test";
import { loadProject } from "../src/project.ts";
import { temporaryFolder } from "./helpers.ts";

const CONFIG = { inputFolders: ["src"], libs: [{ folder: "lib" }], options: {} };

test("finds files in subfolders and keeps project and library apart", (t) => {
  const folder = temporaryFolder(t, {
    "src/zif_top.intf.abap": "INTERFACE zif_top PUBLIC.\nENDINTERFACE.",
    "src/sub/deep/zif_deep.intf.abap": "INTERFACE zif_deep PUBLIC.\nENDINTERFACE.",
    "lib/src/sub/zif_lib.intf.abap": "INTERFACE zif_lib PUBLIC.\nENDINTERFACE.",
  });

  const { registry, files } = loadProject(folder, CONFIG, "unused");

  assert.deepEqual(files.map((file) => file.filename), ["zif_deep.intf.abap", "zif_top.intf.abap"]);
  assert.equal(registry.isDependency(registry.getObject("INTF", "ZIF_LIB")!), true);
  assert.equal(registry.isDependency(registry.getObject("INTF", "ZIF_DEEP")!), false);
});

test("an object of the project wins over the library object of the same name", (t) => {
  const folder = temporaryFolder(t, {
    "src/zif_a.intf.abap": "INTERFACE zif_a PUBLIC. \" project\nENDINTERFACE.",
    "lib/src/zif_a.intf.abap": "INTERFACE zif_a PUBLIC. \" library\nENDINTERFACE.",
  });

  const { registry } = loadProject(folder, CONFIG, "unused");

  assert.match(registry.getFileByName("zif_a.intf.abap")!.getRaw(), /project/);
  assert.equal(registry.isDependency(registry.getObject("INTF", "ZIF_A")!), false);
});

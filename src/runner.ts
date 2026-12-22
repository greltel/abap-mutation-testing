import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { GeneratedFile } from "./transpile.ts";

export interface TestRun {
  /** Broken means that the generated code itself has an error, so no unit test can be the reason. */
  status: "passed" | "failed" | "timeout" | "broken";
  /** What the test run printed, stdout and stderr together. */
  output: string;
  milliseconds: number;
}

/** Enough for any real test run, and a limit for a mutant that prints in an endless loop. */
const MAXIMUM_OUTPUT = 10_000_000;

/** ABAP cannot cause these. Other JavaScript errors stand for a short dump, for example a TypeError. */
const BROKEN_CODE = /^(?:SyntaxError|ReferenceError)\b.*$|^.*\bERR_MODULE_NOT_FOUND\b.*$/m;

/** The line that says why the generated code is broken. */
export function brokenCode(output: string): string | undefined {
  return BROKEN_CODE.exec(output)?.[0].trim();
}

/** Runs the transpiled unit tests from an output folder, in a child process. */
export class TestRunner {
  private readonly outputFolder: string;
  private readonly projectFolder: string;

  /** Deletes what an earlier run left in the output folder. The tests run in the project folder. */
  constructor(outputFolder: string, projectFolder: string) {
    this.outputFolder = outputFolder;
    this.projectFolder = projectFolder;
    fs.rmSync(outputFolder, { recursive: true, force: true });
    this.linkRuntime();
  }

  write(files: readonly GeneratedFile[]): void {
    for (const file of files) {
      const target = path.join(this.outputFolder, file.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, file.code);
    }
  }

  run(timeoutMilliseconds: number): Promise<TestRun> {
    return new Promise((resolve, reject) => {
      const start = performance.now();
      let output = "";
      let timedOut = false;
      const collect = (data: Buffer) => {
        if (output.length < MAXIMUM_OUTPUT) {
          output += data;
        }
      };
      const child = spawn(process.execPath, [path.join(this.outputFolder, "index.mjs")], {
        cwd: this.projectFolder,
        // Most of the time goes into loading the generated code, and one mutant changes only one class of it
        env: { ...process.env, NODE_COMPILE_CACHE: path.join(this.outputFolder, "compile-cache") },
        stdio: ["ignore", "pipe", "pipe"],
      });
      const timer = setTimeout(() => {
        timedOut = true;
        // A mutant can loop without ever returning to the event loop, only SIGKILL ends that
        child.kill("SIGKILL");
      }, timeoutMilliseconds);
      child.stdout.on("data", collect);
      child.stderr.on("data", collect);
      child.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        const failure = brokenCode(output) === undefined ? "failed" : "broken";
        const status = timedOut ? "timeout" : code === 0 ? "passed" : failure;
        resolve({ status, output, milliseconds: performance.now() - start });
      });
    });
  }

  /**
   * The generated code imports @abaplint/runtime. Give it the version that belongs to our transpiler,
   * so the project needs no matching version, or none at all.
   */
  private linkRuntime(): void {
    const runtime = path.dirname(createRequire(import.meta.url).resolve("@abaplint/runtime/package.json"));
    const link = path.join(this.outputFolder, "node_modules", "@abaplint", "runtime");
    fs.mkdirSync(path.dirname(link), { recursive: true });
    // Windows allows a junction without administrator rights, other systems ignore the type
    fs.symlinkSync(runtime, link, "junction");
  }
}

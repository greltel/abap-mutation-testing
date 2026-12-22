import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { GeneratedFile } from "./transpile.ts";

export interface TestRun {
  status: "passed" | "failed" | "timeout";
  /** What the test run printed, stdout and stderr together. */
  output: string;
  milliseconds: number;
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
      const child = spawn(process.execPath, [path.join(this.outputFolder, "index.mjs")], {
        cwd: this.projectFolder,
        stdio: ["ignore", "pipe", "pipe"],
      });
      const timer = setTimeout(() => {
        timedOut = true;
        // A mutant can loop without ever returning to the event loop, only SIGKILL ends that
        child.kill("SIGKILL");
      }, timeoutMilliseconds);
      child.stdout.on("data", (data) => (output += data));
      child.stderr.on("data", (data) => (output += data));
      child.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        const status = timedOut ? "timeout" : code === 0 ? "passed" : "failed";
        resolve({ status, output, milliseconds: performance.now() - start });
      });
    });
  }
}

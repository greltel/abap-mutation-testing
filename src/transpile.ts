import * as abaplint from "@abaplint/core";
import { config as transpilerConfig, OutputLayout, Transpiler } from "@abaplint/transpiler";
import type { IOutput, IOutputFile, ITranspilerOptions } from "@abaplint/transpiler";
// Not exported by the transpiler. This is the only file that may import from its build folder,
// and the reason why the abaplint versions are pinned exactly.
import { HandleABAP } from "@abaplint/transpiler/build/src/handlers/handle_abap.js";
import { UniqueIdentifier } from "@abaplint/transpiler/build/src/unique_identifier.js";
import { UserError } from "./errors.ts";

export type TranspilerOptions = ITranspilerOptions;

/** One generated JavaScript file, its path is relative to the output folder. */
export interface GeneratedFile {
  path: string;
  code: string;
}

export type ObjectResult =
  | { valid: true; files: GeneratedFile[] }
  | { valid: false; errors: string[] };

/**
 * Transpiles a whole project once, and after that single objects of it with changed source.
 * Everything happens in memory.
 */
export class ProjectTranspiler {
  /** The output of the full run, including the scripts that start the unit tests. */
  readonly files: readonly GeneratedFile[];
  private readonly registry: abaplint.IRegistry;
  private readonly options: TranspilerOptions;
  private readonly layout: OutputLayout;

  private constructor(registry: abaplint.IRegistry, options: TranspilerOptions, output: IOutput) {
    this.registry = registry;
    this.options = options;
    this.layout = new OutputLayout(registry);
    this.files = [
      ...output.objects.map((file) => ({ path: file.filename, code: file.chunk.getCode() })),
      { path: "init.mjs", code: output.initializationScript },
      { path: "_init.mjs", code: output.initializationScript2 },
      { path: "index.mjs", code: output.unitTestScript },
    ];
  }

  /** Runs the full transpile. */
  static async create(registry: abaplint.IRegistry, options: TranspilerOptions): Promise<ProjectTranspiler> {
    let output: IOutput;
    try {
      output = await withoutSkipWarnings(() => new Transpiler(options).run(registry));
    } catch (error) {
      throw new UserError(`The project does not transpile:\n${(error as Error).message}`);
    }
    // run() puts the previous configuration back on the registry. Single objects must be parsed
    // with the same configuration as in the full run, so install it again.
    registry.setConfig(new abaplint.Config(JSON.stringify(transpilerConfig)));
    registry.parse();
    return new ProjectTranspiler(registry, options, output);
  }

  /** The parsed form of one source file of the project. */
  parsedFile(filename: string): abaplint.ABAPFile {
    this.registry.parse();
    const file = this.objectOf(filename).getABAPFileByName(filename);
    if (file === undefined) {
      throw new Error(`File is not parsed: ${filename}`);
    }
    return file;
  }

  /**
   * Transpiles the object that owns the file as if the file had the given source.
   * The project itself keeps its original source.
   */
  transpileWith(filename: string, source: string): ObjectResult {
    const original = this.registry.getFileByName(filename);
    if (original === undefined) {
      throw new Error(`File not found in the project: ${filename}`);
    }
    const object = this.objectOf(filename);
    this.registry.updateFile(new abaplint.MemoryFile(original.getFilename(), source));
    try {
      this.registry.parse();
      const errors = this.findErrors(object);
      if (errors.length > 0) {
        return { valid: false, errors };
      }
      return { valid: true, files: this.transpileObject(object) };
    } catch (error) {
      // Some statements only turn out to be unsupported while their JavaScript is generated
      return { valid: false, errors: [(error as Error).message] };
    } finally {
      this.registry.updateFile(original);
    }
  }

  private transpileObject(object: abaplint.ABAPObject): GeneratedFile[] {
    // The full run restarts these counters for every object
    UniqueIdentifier.reset();
    UniqueIdentifier.resetIndexBackup();
    return new HandleABAP(this.options, this.layout)
      .runObject(object, this.registry)
      .map((file: IOutputFile) => ({
        path: this.layout.file(file.object, file.filename),
        code: file.chunk.getCode(),
      }));
  }

  private findErrors(object: abaplint.ABAPObject): string[] {
    const errors: string[] = [];
    for (const file of object.getABAPFiles()) {
      for (const statement of file.getStatements()) {
        if (statement.get() instanceof abaplint.Unknown) {
          errors.push(`${file.getFilename()}:${statement.getStart().getRow()} Unknown statement`);
        }
      }
    }
    if (errors.length === 0 && this.options.ignoreSyntaxCheck !== true) {
      for (const issue of new abaplint.SyntaxLogic(this.registry, object).run().issues) {
        errors.push(`${issue.getFilename()}:${issue.getStart().getRow()} ${issue.getMessage()}`);
      }
    }
    return errors;
  }

  private objectOf(filename: string): abaplint.ABAPObject {
    const file = this.registry.getFileByName(filename);
    const object = file && this.registry.findObjectForFile(file);
    if (!(object instanceof abaplint.ABAPObject)) {
      throw new Error(`Not an ABAP source file of the project: ${filename}`);
    }
    return object;
  }
}

/** The transpiler warns about each object type it skips, for example domains. No unit test needs them. */
async function withoutSkipWarnings<T>(action: () => Promise<T>): Promise<T> {
  const warn = console.warn;
  console.warn = (...args: unknown[]) => {
    if (!String(args[0]).startsWith("Warning: Unsupported object type ")) {
      warn(...args);
    }
  };
  try {
    return await action();
  } finally {
    console.warn = warn;
  }
}

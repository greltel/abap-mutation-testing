# abap-mutation-testing

Mutation testing for ABAP Unit, off-stack. CLI and GitHub Action.

It changes one small thing in your ABAP code, for example `>=` to `>`, and runs your unit tests.
If they still pass, no test checks that behavior: the mutant *survived*.

The code runs without an SAP system, with [abaplint](https://github.com/abaplint/abaplint) and its
[transpiler](https://github.com/abaplint/transpiler). Mutants exist only in memory and as generated
JavaScript, your ABAP files are never changed.

## Status

In development, not on npm yet. What works today:

- One mutator, comparison boundary: `>=` to `>`, `LT` to `LE`, in ABAP and ABAP SQL
- Classes (`*.clas.abap`) of a project with an `abap_transpile.json`, with these limits: one library, no `input_filter`,
  no `options.setup`. A setting that is not supported yet stops the run with a message.

## Try it

```sh
npm ci
npm run build
node dist/cli.js test/fixtures/discount-gap
```

```text
killed        zcl_discount.clas.abap:20:15  >= to >
survived      zcl_discount.clas.abap:22:19  >= to >

2 mutants, 1 survived, score 50%
```

No test of this fixture uses an amount of exactly 100. `test/fixtures/discount-covered` has that test, and no mutant survives.

The project needs `@abaplint/runtime` in its own `node_modules`. Everything the tool writes goes into `.abap-mutation` in the
project folder, add it to `.gitignore`.

## Development

Needs Node 22.18 or newer, which runs the TypeScript sources directly.

```sh
npm run check
```

The abaplint versions are pinned exactly, because the engine uses parts of the transpiler that are not public.
Upgrade them only when the tests pass.

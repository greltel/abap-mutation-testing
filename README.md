# abap-mutation-testing

Mutation testing for ABAP Unit, off-stack. CLI and GitHub Action.

It changes one small thing in your ABAP code, for example `>=` to `>`, and runs your unit tests.
If they still pass, no test checks that behavior: the mutant *survived*.

The code runs without an SAP system, with [abaplint](https://github.com/abaplint/abaplint) and its
[transpiler](https://github.com/abaplint/transpiler). Your ABAP files are never changed.

## Add it to your repository

You need a repository whose ABAP Unit tests already run off-stack with `abap_transpile`.
Add this file as `.github/workflows/mutation.yml`:

```yaml
name: Mutation testing

on:
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  mutation:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: greltel/abap-mutation-testing@main
```

That is all. It reads the `abap_transpile.json` you already have.

- **A pull request** mutates only the lines it changes. If it changes the tests of a class, the whole class is mutated.
- **A manual run** (Actions, Mutation testing, Run workflow) mutates everything.

The summary page of the run shows every class with its color, and the changes that no test noticed:

| | Class | Score | Detected | Survived |
| --- | --- | --- | --- | --- |
| 🟡 | `zcl_discount` | 83% | 5/6 | 1 |

🟢 all changes noticed &nbsp; 🟡 some not noticed &nbsp; 🔴 none noticed

```diff
- ELSEIF amount >= 100.
+ ELSEIF amount > 100.
```

All unit tests still passed with this change, so a test for exactly 100 is missing.

In a pull request the same is also a note under the line in "Files changed". GitHub shows up to ten of them, the summary page
always has all.

### Settings

All of them are optional.

| Input | Meaning | Default |
|---|---|---|
| `threshold` | Fail below this score, 0 to 100 | Survivors never fail the job |
| `since` | Mutate only lines changed since this branch, tag or commit. Needs `fetch-depth: 0` for `actions/checkout` | The target branch in a pull request, otherwise everything |
| `config` | Configuration of `abap_transpile` | `abap_transpile.json` |

```yaml
      - uses: greltel/abap-mutation-testing@main
        with:
          threshold: 80
```

If your tests need a step before `abap_transpile`, put the same step before this one.

## What it changes

| Mutator | Example |
|---|---|
| Comparison boundary | `>=` to `>`, `LT` to `LE` |
| Comparison negation | `=` to `<>`, `>` to `<=` |
| Logical | `AND` to `OR` |
| Boolean | `abap_true` to `abap_false` |
| Arithmetic | `+` to `-`, `*` to `/`, `DIV` to `MOD` |
| Statement removal | takes out an assignment, a method call or a change to a table |

It mutates the methods of global classes and of their local classes, also inside ABAP SQL.
Test classes, programs and function groups are left alone.

## The score

`score = detected / (detected + survived)`

A mutant is detected if a test fails, or if the tests run into the time limit (five times the normal time, at least 10 seconds).
A mutant that is not valid ABAP does not count.

Not every survivor is a missing test. Some changes make no difference to the result, for example cutting a text to its own
length. There is no way to mark these yet, so a threshold of 100 is rarely useful.

Every mutant runs all unit tests, with one mutant on each processor core at the same time.
A pull request is fast, because only its changes are mutated. A manual run of a large repository can take long: count on
about one mutant for every two to four lines of code in methods.

## On your own machine

It is not on npm yet. Needs Node 22.18 or newer.

```sh
git clone https://github.com/greltel/abap-mutation-testing
cd abap-mutation-testing
npm ci
node src/cli.ts ../my-abap-repo
```

`node src/cli.ts --help` shows the options. It writes only into `.abap-mutation` in your repository, a folder that git ignores.

## Development

```sh
npm run check
```

The abaplint versions are pinned exactly, because the engine uses parts of the transpiler that are not public.
Upgrade them only when the tests pass.

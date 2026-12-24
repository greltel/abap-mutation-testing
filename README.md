# abap-mutation-testing

**Would your ABAP Unit tests notice a bug?** This GitHub Action finds out. It makes one small change to your ABAP code, for
example `>=` to `>`, and runs your unit tests. Then it takes the change back and makes the next one. All of this happens in
memory, your ABAP files are never changed.

- If a test fails, your tests **noticed** the change. That is good.
- If all tests still pass, they **missed** it. A real bug in that place could slip through too.

This is called mutation testing, and each small change is a mutant. The score is the share of changes that your tests noticed.
It is not code coverage: a line can be covered, and still nobody checks its result.

It runs off-stack, without an SAP system, with [abaplint](https://github.com/abaplint/abaplint) and its
[transpiler](https://github.com/abaplint/transpiler).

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
      - uses: greltel/abap-mutation-testing@v1
```

That is all. It reads the `abap_transpile.json` you already have.

- **A pull request** checks only the lines it changes. If it changes the tests of a class, the whole class is checked.
- **A manual run** (Actions, Mutation testing, Run workflow) checks everything.

## Read the result

The summary page of the run shows the score of each class it checked, and every change that no test noticed:

| Result | Class | Score | Missed |
| --- | --- | --- | --- |
| 🟡 | `zcl_discount` | 83% | 1 of 6 |

🟢 all changes noticed &nbsp; 🟡 some not noticed &nbsp; 🔴 none noticed

```diff
- ELSEIF amount >= 100.
+ ELSEIF amount > 100.
```

Ask yourself: **would that be a bug?** Here it would, an order of exactly 100 loses its discount. So a test for exactly 100 is
missing.

Sometimes the answer is no, because the result stays the same. For example, it makes no difference whether a text is cut to its
own length or not at all. The tool cannot know that, so ignore such a change. For this reason a score of 100% is rarely
possible, and not the goal.

In a pull request the same is also a note under the line in "Files changed". GitHub shows up to ten of them, the summary page
always has all.

## Settings

All of them are optional.

| Input | Meaning | Default |
|---|---|---|
| `threshold` | Fail below this score, 0 to 100 | The job never fails because of the score |
| `since` | Check only lines changed since this branch, tag or commit. Needs `fetch-depth: 0` for `actions/checkout` | The target branch in a pull request, otherwise everything |
| `exclude` | Classes that are not checked, one name per line. `*` stands for any characters | None |
| `config` | Configuration of `abap_transpile` | `abap_transpile.json` |

```yaml
      - uses: greltel/abap-mutation-testing@v1
        with:
          threshold: 80
          exclude: |
            *_demo
            *_benchmark
```

`exclude` leaves the code of a class and of its local classes alone, so it does not count in the score. The unit tests of the
class still run, and the report names every class that was left out this way. A name that matches no class stops the run with a
message, so you notice a typo.

Use it only for demo, sample and benchmark classes, not for classes that just have no tests. The report is there to show you
those.

A name on the same line needs quotes, `exclude: '*_demo'`, because in YAML a `*` at the start means an alias.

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

It changes the methods of global classes and of their local classes, also inside ABAP SQL.
Test classes, programs and function groups are left alone.

## Good to know

A change also counts as noticed if the tests run into the time limit, five times their normal time and at least 10 seconds.
A change that cannot be tested does not count, the report lists it with the reason.

At the end the unit tests run once more without any change. If they fail then, they are not stable, and the report says so.

All unit tests run for every change, with one change on each processor core at the same time.
A pull request is fast, because only its changes are checked. A manual run of a large repository can take long: count on
about one change for every two to four lines of code in methods.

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
npm run check     # type-check, build and test
npm run compare   # every mutant of a fixture once more with the official abap_transpile
```

`test/fixtures/known-answers` holds the expected result of every mutant next to its line of ABAP. A new mutator needs
its answers there.

The abaplint versions are pinned exactly, because the engine uses parts of the transpiler that are not public.
Upgrade them only when the tests pass.

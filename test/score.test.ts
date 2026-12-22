import assert from "node:assert/strict";
import { test } from "node:test";
import { belowThreshold, scoreOf } from "../src/score.ts";
import { mutant } from "./helpers.ts";

const mutants = (...statuses: Parameters<typeof mutant>[0]["status"][]) => statuses.map((status) => mutant({ status }));

test("a timeout counts as detected, an untestable mutant does not count", () => {
  assert.deepEqual(scoreOf(mutants("killed", "timeout", "survived", "survived", "untestable")), {
    detected: 2,
    survived: 2,
    untestable: 1,
    share: 0.5,
  });
  assert.equal(scoreOf(mutants("untestable")).share, undefined);
  assert.equal(scoreOf([]).share, undefined);
});

test("the threshold itself is enough, and no mutants are never below it", () => {
  const half = scoreOf(mutants("killed", "survived"));
  assert.equal(belowThreshold(half, 50), false);
  assert.equal(belowThreshold(half, 50.1), true);
  assert.equal(belowThreshold(half, undefined), false);
  assert.equal(belowThreshold(scoreOf([]), 100), false);
});

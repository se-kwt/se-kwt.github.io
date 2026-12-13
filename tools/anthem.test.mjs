import test from "node:test";
import assert from "node:assert/strict";
import { currentVerse } from "../src/js/anthem.js";

test("the first verse is lit until a later one reaches the reading line", () => {
  assert.equal(currentVerse([600, 1000, 1400], 440, false), 0);
  assert.equal(currentVerse([100, 420, 800], 440, false), 1);
  assert.equal(currentVerse([-500, -100, 300], 440, false), 2);
});

test("the last verse is lit at the foot of the page even if it cannot reach the line", () => {
  assert.equal(currentVerse([0, 300, 700], 440, true), 2);
});

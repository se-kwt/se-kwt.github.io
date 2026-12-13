// The report book: which pages lie open together.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pagesAt, spreadOf, lastSpread } from "../src/js/book.js";

test("open as a book: the cover stands alone on the right, then pages lie in pairs, and a last even page stands alone on the left", () => {
  assert.deepEqual(pagesAt(0, 78, true), [null, 1]);
  assert.deepEqual(pagesAt(1, 78, true), [2, 3]);
  assert.deepEqual(pagesAt(38, 78, true), [76, 77]);
  assert.deepEqual(pagesAt(39, 78, true), [78, null]);
  assert.equal(lastSpread(78, true), 39);
  assert.equal(lastSpread(77, true), 38);
  assert.deepEqual(pagesAt(38, 77, true), [76, 77]);
});

test("one page at a time on a narrow screen", () => {
  assert.deepEqual(pagesAt(0, 78, false), [null, 1]);
  assert.deepEqual(pagesAt(77, 78, false), [null, 78]);
  assert.equal(lastSpread(78, false), 77);
});

test("any page number finds the opening that shows it, and numbers outside the book are held inside it", () => {
  for (const two of [true, false]) {
    for (let page = 1; page <= 78; page++) assert.ok(pagesAt(spreadOf(page, 78, two), 78, two).includes(page), `${two} ${page}`);
    assert.equal(spreadOf(0, 78, two), 0);
    assert.equal(spreadOf(500, 78, two), lastSpread(78, two));
    assert.equal(spreadOf(NaN, 78, two), 0);
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import innerPages from "../src/_data/innerPages.js";

// A CMS user can write any text into a page file, so its header must never run.
test("a page header written as JavaScript is refused, not run", () => {
  const dir = mkdtempSync(join(tmpdir(), "pages-"));
  mkdirSync(join(dir, "content/pages"), { recursive: true });
  const before = process.cwd();
  process.chdir(dir);
  try {
    for (const lang of ["js", "javascript", "JS"]) {
      writeFileSync("content/pages/x.md", `---${lang}\n{ title: (globalThis.ran = true) }\n---\n`);
      assert.throws(() => innerPages(), /not allowed/, lang);
      assert.equal(globalThis.ran, undefined, lang);
    }
    writeFileSync("content/pages/x.md", "---\ntitle: Plain\n---\n");
    assert.deepEqual(innerPages(), [{ title: "Plain", slug: "x" }]);
  } finally {
    process.chdir(before);
  }
});

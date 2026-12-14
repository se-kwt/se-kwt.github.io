import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

// Every inner page, read fresh from `content/pages/*.md` on each build (Eleventy
// re-evaluates data files on every rebuild, so `npm run dev` picks up edits).
// `src/inner-pages.njk` paginates over this list, one output page per entry.
// Each entry is the page's front matter plus `slug` (the filename without ".md").
const PAGES_DIR = "content/pages";

// gray-matter runs a `---js` header as code. Page files are written through the
// CMS, so that must never happen during a build.
const NO_SCRIPT = {
  engines: {
    javascript: () => {
      throw new Error("JavaScript front matter is not allowed in content/pages.");
    },
  },
};

// A page file with one of these names would be written over the editor or the site's own files.
const RESERVED = new Set(["admin", "assets", "css", "js"]);

export default () =>
  fs
    .readdirSync(PAGES_DIR)
    .filter((filename) => filename.endsWith(".md") && !RESERVED.has(filename.slice(0, -".md".length).toLowerCase()))
    .sort()
    .map((filename) => {
      const { data } = matter(fs.readFileSync(path.join(PAGES_DIR, filename), "utf8"), NO_SCRIPT);
      return { ...data, slug: filename.slice(0, -".md".length) };
    });

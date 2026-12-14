import fs from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import MarkdownIt from "markdown-it";
import { pageArt, registerSiteFilters } from "./src/admin/site-filters.js";

export { pageArt };

// Inner-page content lives in `content/pages/*.md` — a plain directory Decap
// CMS edits directly, outside Eleventy's "src" input dir. `src/_data/innerPages.js`
// reads those files fresh on every build and `src/inner-pages.njk` paginates over
// them, so `npm run dev` picks up edits to them just like the content/*.json files.
const PAGES_DIR = "content/pages";

// `html: true` lets inner-page content author raw HTML (e.g. the literal
// `<br>` the Chairman's Message sign-off needs); `typographer: true` turns
// plain straight quotes/dashes typed by a content editor into their
// typographic Unicode equivalents (smart quotes, em/en dashes) so markdown
// source can stay plain ASCII.
const markdownIt = new MarkdownIt({ html: true, typographer: true });

// Pixel size of a photo under src/, read from the file header (JPEG, PNG or WebP); null when the file is missing.
const photoSizes = new Map();
const readPhotoFile = (file) => {
  let buf;
  try { buf = fs.readFileSync(file); } catch { return null; }
  if (buf.length > 30 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
    return null;
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i += 1; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
};
export const photoSize = (src) => {
  if (!photoSizes.has(src)) photoSizes.set(src, readPhotoFile(path.join("src", src)));
  return photoSizes.get(src);
};

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/js");
  eleventyConfig.addPassthroughCopy("src/assets");
  // index.html is a template (it gets the script key below), so it is not also copied as it stands.
  eleventyConfig.addPassthroughCopy("src/admin/*.{js,css,yml}");
  // One key per build for the pages' script policy; none under `npm run dev`, which adds its own reload script.
  eleventyConfig.addGlobalData("cspNonce", () => (process.env.ELEVENTY_RUN_MODE === "serve" ? "" : randomBytes(18).toString("base64")));
  // The Decap preview renders markdown with the same library as the build.
  eleventyConfig.addPassthroughCopy({ "node_modules/markdown-it/dist/markdown-it.min.js": "admin/vendor/markdown-it.min.js" });
  eleventyConfig.addPassthroughCopy({ "node_modules/nunjucks/browser/nunjucks.min.js": "admin/vendor/nunjucks.min.js" });
  // PDF.js draws the report book on the CSR page (js/report.js loads it from here, only when the book is near the screen).
  for (const [from, to] of [["legacy/build/pdf.min.mjs", "pdf.min.mjs"], ["legacy/build/pdf.worker.min.mjs", "pdf.worker.min.mjs"],
    ["cmaps", "cmaps"], ["standard_fonts", "standard_fonts"]]) {
    eleventyConfig.addPassthroughCopy({ [`node_modules/pdfjs-dist/${from}`]: `js/vendor/pdfjs/${to}` });
  }
  // Nothing in src/assets is a template: it holds uploads and asset notes, all
  // passthrough-copied static files. Ignoring the whole folder also means an
  // uploaded .11ty.js or .njk file is never run by the build.
  eleventyConfig.ignores.add("src/assets/**");

  registerSiteFilters(eleventyConfig, { markdownIt, readPhotoSize: photoSize });

  // Edits under content/pages/ and content/*.json sit outside "src", so watch them explicitly.
  eleventyConfig.addWatchTarget(`${PAGES_DIR}/**/*.md`);

  // content/*.json (homepage.json, our-story.json, settings.json, site.json)
  // are read fresh by src/_data/*.js on every build.
  eleventyConfig.addWatchTarget("content/*.json");

  return {
    dir: { input: "src", includes: "_includes", layouts: "_layouts", data: "_data", output: "_site" },
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
}

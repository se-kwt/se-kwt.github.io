// Template data for src/inner-pages.njk: one page per entry in src/_data/innerPages.js
// (the files in content/pages/). The layout reads each page's fields as top-level
// variables (title, blocks, ...), so `eleventyComputed` lifts every front-matter
// field off the paginated item. Add a name to FIELDS if a field is added to the
// Inner Pages collection in src/admin/config.yml.
const FIELDS = [
  "title", "headTitle", "crumbLabel", "lead", "eyebrow", "blocks",
  "headNoindexComment", "headIntroComment", "headSafetyNetsComment", "headTestHarnessComment",
];

export default {
  layout: "page.njk",
  styles: ["tokens", "base", "header", "intro", "hero", "page", "footer"],
  pagination: { data: "innerPages", size: 1, alias: "pg" },
  permalink: (data) => `/${data.pg.slug}/index.html`,
  eleventyComputed: Object.fromEntries(FIELDS.map((field) => [field, (data) => data.pg[field]])),
};

// Template data for src/inner-pages.njk: one page per entry in src/_data/innerPages.js
// (the files in content/pages/). The layout reads each page's fields as top-level
// variables (title, blocks, ...), so `eleventyComputed` lifts every front-matter
// field off the paginated item. Add a name to FIELDS if a field is added to the
// Inner Pages collection in src/admin/config.yml.
const FIELDS = [
  "title", "headTitle", "crumbLabel", "lead", "eyebrow", "heroImage", "blocks", "pageVariant", "sectionStyle", "portrait", "intro",
  "headNoindexComment", "headIntroComment", "headSafetyNetsComment", "headTestHarnessComment",
];

export default {
  styles: ["tokens", "base", "header", "intro", "hero", "shapes", "page", "divisions", "closing", "design", "footer"],
  pagination: { data: "innerPages", size: 1, alias: "pg" },
  permalink: (data) => `/${data.pg.slug}/index.html`,
  eleventyComputed: {
    ...Object.fromEntries(FIELDS.map((field) => [field, (data) => data.pg[field]])),
    // pageVariant "message" (chairman / principal / vice principal) uses src/_layouts/page-message.njk, which extends page.njk
    layout: (data) => (data.pg.pageVariant === "message" ? "page-message.njk" : "page.njk"),
  },
};

// Template data for src/inner-pages.njk: one page per entry in src/_data/innerPages.js
// (the files in content/pages/). The layout reads each page's fields as top-level
// variables (title, blocks, ...), so `eleventyComputed` lifts every front-matter
// field off the paginated item. Add a name to FIELDS if a field is added to the
// Inner Pages collection in src/admin/config.yml.
const FIELDS = [
  "title", "headTitle", "crumbLabel", "lead", "eyebrow", "heroImage", "blocks", "pageVariant", "sectionStyle", "portrait", "intro",
  "headNoindexComment", "headIntroComment", "headSafetyNetsComment", "headTestHarnessComment",
];

const STYLES = ["tokens", "base", "header", "intro", "hero", "shapes", "page", "divisions", "closing", "design", "footer"];
// page styles with a layout of their own; every other page uses page.njk
const LAYOUTS = { message: "page-message.njk", fees: "page-fees.njk" };

export default {
  pagination: { data: "innerPages", size: 1, alias: "pg" },
  permalink: (data) => `/${data.pg.slug}/index.html`,
  eleventyComputed: {
    ...Object.fromEntries(FIELDS.map((field) => [field, (data) => data.pg[field]])),
    // pageVariant "message" (chairman / principal / vice principal) and "fees" extend page.njk
    layout: (data) => LAYOUTS[data.pg.pageVariant] || "page.njk",
    styles: (data) => (data.pg.pageVariant === "fees" ? [...STYLES, "fees"] : STYLES),
  },
};

import { layoutFor, stylesFor } from "./admin/page-layouts.js";

// Template data for src/inner-pages.njk: one page per entry in src/_data/innerPages.js
// (the files in content/pages/). The layout reads each page's fields as top-level
// variables (title, blocks, ...), so `eleventyComputed` lifts every front-matter
// field off the paginated item. Add a name to FIELDS if a field is added to the
// Inner Pages collection in src/admin/config.yml.
const FIELDS = [
  "title", "headTitle", "crumbLabel", "lead", "eyebrow", "heroImage", "blocks", "pageVariant", "amenityStyle", "sectionStyle", "portrait", "intro",
  "headNoindexComment", "headIntroComment", "headSafetyNetsComment", "headTestHarnessComment",
];

export default {
  pagination: { data: "innerPages", size: 1, alias: "pg" },
  permalink: (data) => `/${data.pg.slug}/index.html`,
  eleventyComputed: {
    ...Object.fromEntries(FIELDS.map((field) => [field, (data) => data.pg[field]])),
    // pageVariant "message" (chairman / principal / vice principal), "fees", "admissions", "clubs", "family", "calendar", "anthem", "amenity", "community" and "gallery" extend page.njk
    layout: (data) => layoutFor(data.pg.pageVariant),
    styles: (data) => stylesFor(data.pg.pageVariant),
  },
};

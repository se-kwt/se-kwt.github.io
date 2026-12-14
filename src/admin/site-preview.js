// Draws a page from its editor fields with the website's own templates and filters, so the preview matches the published site.
// Used by preview.js in the editor and by tools/preview.test.mjs, which compares it with the real build.
import { registerSiteFilters } from "./site-filters.js";
import { layoutFor, stylesFor } from "./page-layouts.js";
import { calendarView } from "../js/calendar-view.js";
import { feesView } from "../js/fee-view.js";

// the same result as Eleventy's `slugify` filter for the headings and titles these pages hold
const slugify = (value) => String(value || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "")
  .replace(/&/g, " and ").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Editors can leave an optional list or group out altogether; the templates expect the shapes a saved file has.
const clone = (value) => JSON.parse(JSON.stringify(value ?? {}));

export function createSitePreview({ nunjucks, markdownIt, data, readPhotoSize }) {
  const loader = {
    getSource(name) {
      const key = name.replace(/^\.\//, "");
      if (data.templates[key] === undefined) throw new Error("No template " + name);
      return { src: data.templates[key], path: key, noCache: false };
    },
  };
  const env = new nunjucks.Environment(loader, { autoescape: true });
  registerSiteFilters(
    { addFilter: (name, filter) => env.addFilter(name, filter), getFilter: (name) => env.getFilter(name) },
    { markdownIt, readPhotoSize: readPhotoSize || ((src) => data.photoSizes[src] || null) },
  );
  env.addFilter("slugify", slugify);

  const globals = (extra) => ({
    site: data.site,
    settings: data.settings,
    homepage: data.homepage,
    ourStory: data.ourStory,
    calendar: calendarView(clone(data.calendar)),
    fees: feesView(clone(data.fees)),
    ...extra,
  });

  const page = (fields, slug, extra) => env.render(layoutFor(fields.pageVariant), globals({
    ...fields, ...extra, styles: stylesFor(fields.pageVariant), page: { url: "/" + slug + "/" }, content: "",
  }));

  return {
    // `name` is the file's name in the editor's configuration (admin/config.yml), `entry` the fields being edited.
    render(name, entry) {
      const fields = clone(entry);
      if (name === "homepage") return env.render("home.njk", globals({ homepage: fields, page: { url: "/" }, content: "" }));
      if (name === "our-story") return env.render("our-story.njk", globals({ ourStory: fields, page: { url: "/our-story/" }, content: "" }));
      const saved = (slug) => data.pages.find((p) => p.slug === slug);
      if (name === "fee-figures") return page(saved("fees-schedules"), "fees-schedules", { fees: feesView(fields) });
      if (name === "calendar-dates") return page(saved("calendar"), "calendar", { calendar: calendarView(fields) });
      return page(fields, name);
    },
  };
}

// Which layout and stylesheets an inner page uses, shared by the site build (inner-pages.11tydata.js) and the editor preview.
export const STYLES = ["tokens", "base", "header", "intro", "hero", "shapes", "page", "divisions", "closing", "design", "footer"];
// page styles with a layout of their own; every other page uses page.njk
export const LAYOUTS = { message: "page-message.njk", fees: "page-fees.njk", admissions: "page-admissions.njk", clubs: "page-clubs.njk", family: "page-family.njk", calendar: "page-calendar.njk", anthem: "page-anthem.njk", amenity: "page-amenity.njk", community: "page-community.njk", gallery: "page-gallery.njk" };
const OWN_STYLES = ["fees", "admissions", "clubs", "family", "calendar", "anthem", "amenity", "community", "gallery"];
// the Community pages borrow the headline, words and closing box of the Parent Life page
const BORROWS = { community: ["family"] };

export const layoutFor = (variant) => LAYOUTS[variant] || "page.njk";
export const stylesFor = (variant) => (OWN_STYLES.includes(variant) ? [...STYLES, ...(BORROWS[variant] || []), variant] : STYLES);

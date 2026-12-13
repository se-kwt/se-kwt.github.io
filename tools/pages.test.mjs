// Inner-page template: builds the site once into a temporary folder and checks the markup.
import "../src/admin/list-icons.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pageArt } from "../eleventy.config.js";

let out;
const html = (slug) => fs.readFileSync(path.join(out, slug, "index.html"), "utf8");
const main = (slug) => html(slug).split("<!-- build:page -->")[1].split("<!-- /build:page -->")[0];

before(() => {
  out = fs.mkdtempSync(path.join(os.tmpdir(), "aiis-pages-"));
  execFileSync("npx", ["eleventy", `--output=${out}`, "--quiet"], { stdio: "pipe" });
});
after(() => fs.rmSync(out, { recursive: true, force: true }));

const wide = () => ({ w: 1500, h: 400 });
const narrow = () => ({ w: 800, h: 600 });

test("an editor's banner photo keeps the page photo too", () => {
  const art = pageArt({ src: "/assets/a.jpg" }, { src: "/assets/b.jpg" }, narrow);
  assert.equal(art.banner, "/assets/a.jpg");
  assert.equal(art.photo.src, "/assets/b.jpg");
});

test("a wide first photo moves into the title band", () => {
  assert.deepEqual(pageArt(undefined, { src: "/assets/b.jpg" }, wide), { banner: "/assets/b.jpg", photo: null });
});

test("a narrow photo, or one with no file, stays under the intro", () => {
  for (const sizeOf of [narrow, () => null]) {
    const art = pageArt({ src: "" }, { src: "/assets/b.jpg" }, sizeOf);
    assert.equal(art.banner, "");
    assert.equal(art.photo.src, "/assets/b.jpg");
  }
});

test("a banner that is also the first photo is shown once", () => {
  assert.deepEqual(pageArt({ src: "/assets/b.jpg" }, { src: "/assets/b.jpg" }, narrow), { banner: "/assets/b.jpg", photo: null });
});

test("every inner page has a photo behind its title", () => {
  const slugs = fs.readdirSync("content/pages").filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
  assert.equal(slugs.length, 49);
  const without = slugs.filter((slug) => !/class="page[^"]* page--banner"/.test(main(slug)));
  assert.deepEqual(without, []);
  for (const slug of slugs) {
    const src = main(slug).match(/--banner: url\('([^']+)'\)/)[1];
    assert.ok(fs.existsSync(path.join("src", src)), `${slug}: ${src}`);
  }
});

test("a small photo stays in the page under a banner of its own", () => {
  assert.doesNotMatch(main("primary-school"), /class="page-photo"/);
  assert.doesNotMatch(main("gymnasium"), /class="page-photo"/);
  assert.match(main("assembly"), /class="ds-frame ds-frame--campus"/);
});

test("Our History opens with the two boxes, then carries on with its sections", () => {
  const page = main("our-history");
  assert.match(page, /class="ds-intro__grid"/);
  assert.match(page, /class="ds-eyebrow">Where it began</);
  assert.doesNotMatch(page, /classrooms\.jpg|class="page-photo"|aria-label="Where it began"/);
  assert.ok(page.indexOf("ds-intro__grid") < page.indexOf('aria-label="Milestones along the way"'));
});

test("Our History shows milestones as colour blocks and what stayed the same as photo cards", () => {
  const page = main("our-history");
  assert.equal([...page.matchAll(/class="page-milestones__item"/g)].length, 5);
  assert.equal([...page.matchAll(/class="page-cards__item"/g)].length, 3);
  // as in the reference: title and description share one block over the photo, the description opening under the title
  assert.equal([...page.matchAll(/<div class="ds-frame" tabindex="0">(?:(?!<\/li>)[\s\S])*?<div class="page-cards__over"><h3 class="page-cards__title">[^<]+<\/h3><div class="page-cards__more"><div><p class="page-cards__text">/g)].length, 3);
  assert.doesNotMatch(page, /AIIS to confirm: year/);
});

test("Our History shows the campus levels as opening panels with an address bar", () => {
  const page = main("our-history");
  assert.equal([...page.matchAll(/class="page-panels__item[ "]/g)].length, 3);
  assert.equal([...page.matchAll(/class="page-panels__item is-open"/g)].length, 1);
  assert.match(page, /class="page-panels__bar"/);
  assert.match(page, /class="page-panels__button" href="\/visit-campus"/);
});

test("sections carry no 01, 02 numbers", () => {
  assert.doesNotMatch(main("our-history"), /page-section__number/);
});

test("no page asks for a photo that is missing", () => {
  const slugs = fs.readdirSync("content/pages").map((f) => f.slice(0, -3));
  for (const slug of slugs) {
    assert.doesNotMatch(main(slug), /data-temp-photo|\[AIIS to supply\]/, slug);
    const banner = main(slug).match(/--banner: url\('([^']+)'\)/)[1];
    assert.ok(!main(slug).includes(`<img src="${banner}"`), `${slug}: banner photo shown twice`);
    for (const [, src] of main(slug).matchAll(/<img src="(\/assets\/[^"]+)"/g)) assert.ok(fs.existsSync(path.join("src", src)), `${slug}: ${src}`);
  }
});

test("no page ends with a row of buttons", () => {
  for (const slug of [...fs.readdirSync("content/pages").map((f) => f.slice(0, -3)), "our-story"]) {
    assert.doesNotMatch(main(slug), /class="page-closing/, slug);
  }
});

test("Our Story keeps its own banner", () => {
  assert.match(main("our-story"), /--banner: url\('\/assets\/photos\/pages\/student-leadership-program\.jpg'\)/);
});

test("Vision and Mission keeps its text and photos in the design system layout", () => {
  const page = main("vision-mission");
  assert.match(page, /class="page page--vision page--banner"/);
  assert.match(page, /class="ds-intro__grid"/);
  assert.match(page, /student-article-magazine\.jpg/);
  assert.equal([...page.matchAll(/class="page-section__media"/g)].length, 2);
  assert.equal([...page.matchAll(/<li>[^<]*\([^<]*<\/li>|<li>Pride in Heritage and Glory in Future<\/li>/g)].length, 10);
});

test("message pages set the portrait beside the whole letter", () => {
  for (const slug of ["chairmans-message", "principals-message", "vice-principal-message"]) {
    const page = main(slug);
    assert.match(page, /class="page-message__split page-message__split--portrait"/, slug);
    assert.match(page, /class="ds-frame page-message__portrait"/, slug);
    assert.ok(page.indexOf("page-message__portrait") < page.indexOf("page-message__open"), slug);
    assert.ok(page.indexOf("page-message__open") < page.indexOf("page-message__signoff"), slug);
    assert.doesNotMatch(page, /page-message__divider/, slug);
  }
  assert.match(main("chairmans-message"), /class="page-message__closing"[^>]*>\s*<p>Thank you for trusting us/);
});

test("Our Campus is built from the design system pieces", () => {
  const page = main("our-campus");
  assert.match(page, /class="page page--campus page--banner"/);
  assert.match(page, /class="ds-intro__grid"/);
  assert.equal([...page.matchAll(/class="page-stats__item"/g)].length, 4);
  // classrooms and auditorium each get a notched photo beside their text
  assert.equal([...page.matchAll(/class="page-section__media"/g)].length, 2);
  assert.equal([...page.matchAll(/class="page-cards__item"/g)].length, 4);
  assert.equal([...page.matchAll(/class="page-panels__item[ "]/g)].length, 4);
  assert.match(page, /class="page-panels__button" href="\/visit-campus"/);
  assert.doesNotMatch(page, /AIIS to confirm/);
  for (const slug of ["classrooms", "auditorium", "badminton", "cricket", "basket-ball", "soccer", "open-ground", "swimming-pool", "gymnasium", "play-area"]) {
    assert.match(page, new RegExp(`href="/${slug}"`), slug);
  }
});

// Ordinary pages (no page style of their own, no hand-placed story block) all share the standard design.
const standardSlugs = () =>
  fs.readdirSync("content/pages").map((f) => f.slice(0, -3)).filter((slug) => {
    const source = fs.readFileSync(`content/pages/${slug}.md`, "utf8");
    return !/^pageVariant:/m.test(source) && !/type: story/.test(source);
  });

test("every ordinary page uses the standard design with a headline", () => {
  assert.ok(standardSlugs().length >= 19); // the Admissions, Clubs, Parent Life, Calendar, Anthem, Amenities, Community and message pages have their own layouts
  for (const slug of standardSlugs()) {
    const page = main(slug);
    assert.match(page, /class="page page--standard( page--showcase)?( page--life)? page--banner"/, slug);
    assert.match(page, /class="page-intro__heading/, slug);
    assert.doesNotMatch(page, /class="page-photo"/, slug);
  }
});

test("the standard opening is a text card beside a photo", () => {
  for (const slug of ["kindergarten-school", "primary-school", "middle-school", "assembly"]) {
    const page = main(slug);
    assert.match(page, /class="ds-intro__grid page-pair"/, slug);
    assert.match(page, /class="ds-eyebrow">/, slug);
    assert.match(page, /class="ds-frame ds-frame--campus"/, slug);
    assert.match(page, /CBSE and Cambridge IGCSE, from Pre-KG/, slug);
  }
});

const sectionsOf = (slug) => main(slug).split('<section class="page-section').slice(1);

test("a standard section with only a list keeps it beside the photo", () => {
  assert.ok(sectionsOf("health-wellness").some((part) => part.includes("page-section__grid--media") && part.includes('class="page-icons ')));
});

test("a standard section with cards and no opening words shows its photo below them", async () => {
  const filters = {};
  const stub = new Proxy({ addFilter: (name, fn) => (filters[name] = fn), getFilter: (name) => filters[name] }, { get: (target, key) => target[key] || (key === "ignores" ? new Set() : () => {}) });
  (await import("../eleventy.config.js")).default(stub);
  const photo = { type: "image", src: "/assets/a.jpg" };
  const cards = { type: "features", items: [{ heading: "One", text: "Two" }] };
  const { sections } = filters.standardSections([{ type: "richtext", body: "## Why" }, photo, cards], "");
  assert.equal(sections[0].media, null);
  assert.deepEqual(sections[0].wide, [cards, photo]);
});

test("a standard page's intro loses none of its words", () => {
  assert.match(main("primary-school"), /favouring broad-based, enquiring learning/);
});

test("a long list runs across the page instead of down the side of a photo", async () => {
  const filters = {};
  const stub = new Proxy({ addFilter: (name, fn) => (filters[name] = fn), getFilter: (name) => filters[name] }, { get: (target, key) => target[key] || (key === "ignores" ? new Set() : () => {}) });
  (await import("../eleventy.config.js")).default(stub);
  const photo = { type: "image", src: "/assets/a.jpg" };
  const list = { type: "points", items: Array.from({ length: 9 }, (_, i) => `Item ${i}`) };
  const { sections } = filters.standardSections([{ type: "richtext", body: "## Why" }, photo, list], "");
  assert.equal(sections[0].media, null);
  assert.deepEqual(sections[0].wide, [list, photo]);
});

test("Clubs: the opening with its two facts, a tab for each interest group, every club once, then the closing words", () => {
  const page = main("clubs");
  assert.match(page, /class="page page--clubs page--life page--banner"/);
  assert.equal([...page.matchAll(/class="clubs-fact"/g)].length, 2);
  assert.match(page, /class="clubs-frame"[^>]*><div class="ds-frame"><figure class="tp ds-frame__photo">[\s\S]*?<span class="plus"/); // the badge sits in the photo's notch
  const tabs = [...page.matchAll(/data-club-tab="([^"]+)"[^>]*>(?:<[^>]+>)*([^<]+)/g)].map((m) => m[2].trim());
  assert.deepEqual(tabs, ["All clubs", "Art &amp; making", "Stage &amp; voice", "Words &amp; discovery", "Wellbeing &amp; service"]);
  const cards = [...page.matchAll(/class="clubs-card" data-club-group="(\d)"[\s\S]*?<span class="clubs-card__name">([\s\S]*?)<\/span>/g)];
  assert.equal(cards.length, 24);
  assert.equal(new Set(cards.map((m) => m[2])).size, 24);
  assert.deepEqual([1, 2, 3, 4].map((n) => cards.filter((m) => m[1] === String(n)).length), [7, 6, 7, 4]);
  assert.match(page, /Yoga, Zumba &amp; Aerobics/);
  assert.doesNotMatch(page, /list-icons\.svg#star/); // every club has an icon that matches its name
  // the ending is the site's own pair: the words in the off-white panel, then the notched photo with its "+"
  assert.match(page, /clubs-card[\s\S]*class="ds-intro__grid page-pair"[\s\S]*ds-promise[\s\S]*Whichever club a student picks[\s\S]*ds-frame--campus[\s\S]*<figure[\s\S]*class="plus"/);
});

test("each sport page leads on to the other sports, with no photo of a different one beside its words", () => {
  for (const slug of ["badminton", "cricket", "basket-ball", "soccer"]) {
    const page = main(slug);
    assert.equal([...page.matchAll(/class="page-cards__item"/g)].length, 3, slug);
    assert.doesNotMatch(page, /ds-frame--campus/, slug);
    assert.doesNotMatch(page, new RegExp(`href="/${slug}">About`), slug);
  }
});

test("a wide poster is shown whole, not cropped into the opening frame", () => {
  const page = main("das-trailblazer");
  assert.doesNotMatch(page, /ds-frame--campus/);
  assert.match(page, /<figure class="tp"><img src="\/assets\/photos\/pages\/das-trailblazer\.jpg"/);
});

// A page can ask for its sections as colour bands (`sectionStyle: bands` in its front matter).
const bandsOf = (slug) => main(slug).split('<section class="page-band').slice(1);

test("the Curriculum page shows each stage as a full-width colour band, light then navy", () => {
  const bands = bandsOf("curriculum-choices");
  assert.equal(bands.length, 2);
  assert.doesNotMatch(bands[0].split(">")[0], /page-band--navy/);
  assert.match(bands[1].split(">")[0], /page-band--navy/);
  assert.match(bands[0], /class="page-band__word" aria-hidden="true">Preschool</);
  assert.match(bands[1], /class="page-band__word" aria-hidden="true">Primary &amp; secondary</);
  assert.deepEqual(bands.map((band) => iconsOf(band).length), [10, 7]);
  assert.match(main("curriculum-choices"), /class="ds-intro__grid page-pair"/);
});

test("the Outcomes career guidance list is a navy colour band", () => {
  const [band] = bandsOf("outcomes");
  assert.match(band.split(">")[0], /page-band--navy/);
  assert.match(band.split(">")[0], /aria-label="College and career guidance"/);
  assert.equal(iconsOf(band.split("</section>")[0]).length, 5);
});

// how many colour bands each page that asks for them should show
const BANDS = { "curriculum-choices": 2, "kindergarten-school": 1, "student-leadership-program": 1, outcomes: 1 };

test("pages that do not ask for colour bands get none", () => {
  for (const slug of standardSlugs().filter((s) => !BANDS[s])) assert.equal(bandsOf(slug).length, 0, slug);
});

test("the Student Leadership list is a navy colour band", () => {
  const [band] = bandsOf("student-leadership-program");
  assert.match(band.split(">")[0], /page-band--navy/);
  assert.equal(iconsOf(band.split("</section>")[0]).length, 5);
});

test("only the last Kindergarten section is a colour band, in navy", () => {
  const bands = bandsOf("kindergarten-school");
  assert.equal(bands.length, 1);
  assert.match(bands[0].split(">")[0], /page-band--navy/);
  assert.match(bands[0], /class="page-band__word" aria-hidden="true">Impact</);
  assert.match(bands[0], /Over a year in our Kindergarten/);
  assert.equal(iconsOf(bands[0]).length, 5);
  assert.equal(sectionsOf("kindergarten-school").length, 2);
});

// The editor preview (src/admin/preview.js) has its own copy of the layout: render every page with stand-ins for Decap's globals.
test("the editor preview renders every page, ordinary ones in the standard design", async () => {
  const require = (await import("node:module")).createRequire(import.meta.url);
  const vm = await import("node:vm");
  const { default: matter } = await import("gray-matter");
  const templates = {};
  const h = (tag, props, ...children) => ({ tag, props: props || {}, children });
  const context = {
    window: { markdownit: (options) => require("markdown-it")(options) },
    document: { createElement: () => ({ set innerHTML(v) { this.value = v; } }) },
    h,
    createClass: (spec) => spec,
    CMS: { registerPreviewStyle() {}, registerPreviewTemplate: (name, component) => (templates[name] = component) },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync("src/admin/list-icons.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("src/admin/preview.js", "utf8"), context);
  const classes = (node, found = []) => {
    if (Array.isArray(node)) node.forEach((n) => classes(n, found));
    else if (node && node.tag) { found.push(node.props.className || ""); classes(node.children, found); }
    return found;
  };
  for (const file of fs.readdirSync("content/pages")) {
    const slug = file.slice(0, -3);
    const { data } = matter(fs.readFileSync(`content/pages/${file}`, "utf8"));
    const component = templates[slug];
    assert.ok(component, `${slug} has no preview`);
    const tree = component.render.call({
      props: { entry: { get: () => ({ toJS: () => structuredClone(data) }) } },
      state: component.getInitialState(), measure() {},
    });
    assert.equal(classes(tree).some((c) => c.includes("page--standard")), standardSlugs().includes(slug), slug);
    if (slug === "kindergarten-school") assert.match(JSON.stringify(tree), /class=\\"page-icons /, "the preview shows the icon list");
    assert.equal(classes(tree).filter((c) => c.startsWith("page-band ") || c === "page-band").length, BANDS[slug] || 0, `${slug} preview bands`);
  }
});

const iconsOf = (page) => [...page.matchAll(/list-icons\.svg#([a-z]+)"/g)].map((m) => m[1]);
const listsOf = (slug) => [...main(slug).matchAll(/<ul class="(page-icons[^"]*)">([\s\S]*?)<\/ul>/g)].map((m) => ({ classes: m[1], icons: iconsOf(m[2]), body: m[2] }));

test("each point on the Kindergarten page has its own matching icon", () => {
  const [list] = listsOf("kindergarten-school");
  assert.deepEqual(list.icons, ["person", "star", "chat", "cap", "bulb"]);
  assert.match(list.classes, /page-icons--titles/);
  assert.match(list.body, /<span class="page-icons__label">Build confidence<\/span>/);
});

test("every bulleted list on every page is an icon list, with an icon chosen for each item", () => {
  const sprite = fs.readFileSync("src/assets/art/list-icons.svg", "utf8");
  const { iconFor } = globalThis.aiisListIcons;
  let items = 0;
  for (const file of fs.readdirSync("content/pages")) {
    const slug = file.slice(0, -3);
    assert.doesNotMatch(main(slug), /<ul class="page-points"|<li class="page-points__item"/, slug);
    for (const list of listsOf(slug)) {
      for (const [, label] of list.body.matchAll(/<span class="page-icons__label">([\s\S]*?)<\/span><\/li>/g)) {
        items += 1;
        assert.ok(iconFor(label), `${slug}: no icon matches "${label}"`);
      }
      for (const name of list.icons) assert.ok(sprite.includes(`<symbol id="${name}"`), `${slug}: ${name} is not drawn`);
    }
  }
  assert.ok(items >= 85, `only ${items} list items found`); // the Community lists are drawn by their own layout
});

test("long lists use the compact layout and long sentences are not set in capitals", () => {
  assert.match(listsOf("curriculum-choices")[0].classes, /page-icons--many/);
  assert.doesNotMatch(listsOf("kindergarten-school")[0].classes, /page-icons--many/);
  assert.doesNotMatch(listsOf("inquire")[0].classes, /page-icons--titles/);
});

test("a link inside a list item survives the icon layout", () => {
  assert.match(main("visit-campus"), /page-icons__label">[^\n]*?<a href="/);
});

test("on the IGCSE page only Extracurricular activities uses the Our History cards", () => {
  const page = main("best-igcse-cambridge-school-in-kuwait");
  assert.deepEqual(
    [...page.matchAll(/<section class="(page-section|page-showcase)[^"]*" aria-label="([^"]+)"/g)].map((m) => [m[1], m[2]]),
    [["page-section", "Why choose Cambridge IGCSE at AIIS?"], ["page-section", "Academic program overview"],
      ["page-showcase", "AIIS commitment to excellence"], ["page-section", "Extracurricular activities"], ["page-showcase", "Facilities"]]);
  assert.equal([...page.matchAll(/class="page-cards__item"/g)].length, 3);
  assert.equal([...page.matchAll(/class="page-panels__item[ "]/g)].length, 4);
  assert.match(page, /<div class="ds-frame"><figure class="tp ds-frame__photo"><img src="\/assets\/photos\/divisions\/flourish-photo\.jpg"/);
});

test("the IGCSE academic program is three subject groups, each subject its own tag", () => {
  const page = main("best-igcse-cambridge-school-in-kuwait");
  assert.deepEqual([...page.matchAll(/<h3 class="page-groups__name">.*?<\/svg>([^<]+)<\/h3>/g)].map((m) => m[1]), ["Core", "Electives", "Also"]);
  assert.deepEqual([...page.matchAll(/<ul class="page-groups__tags">(.*?)<\/ul>/g)].map((m) => m[1].match(/<li>/g).length), [6, 6, 1]);
});

// Fees & Schedules has its own layout (page-fees.njk); the figures come from content/fees.json.
test("the fees page shows a fee finder and tables with the totals added up", () => {
  const page = main("fees-schedules");
  assert.match(page, /class="page page--fees page--banner"/);
  assert.match(page, /data-fee-finder hidden/); // shown by fees.js; without scripts the tables are the whole answer
  assert.equal([...page.matchAll(/type="radio" name="fee-class"/g)].length, 5);
  assert.deepEqual([...page.matchAll(/<td data-label="Total per year"[^>]*>KD (\d+)<\/td>/g)].map((m) => Number(m[1])), [575, 575, 700, 800, 990]);
  assert.doesNotMatch(page, /style="text-align/);
});

test("the fees page lists every bus area once, in the finder and in the area cards", () => {
  const page = main("fees-schedules");
  const fees = JSON.parse(fs.readFileSync("content/fees.json", "utf8"));
  const areas = fees.transport.flatMap((group) => group.areas);
  const options = [...page.split('id="fee-area"')[1].split("</select>")[0].matchAll(/<option value="(\d+)"[^>]*>([^<]+)<\/option>/g)];
  assert.equal(options.length, areas.length + 1);
  assert.equal(options[0][1], "0");
  assert.equal([...page.matchAll(/class="fees-bus__card"/g)].length, fees.transport.length);
  for (const area of areas) assert.match(page, new RegExp(`<li>${area}</li>`), area);
});

test("the fee finder starts on the first class with its own figures filled in", () => {
  const result = main("fees-schedules").split('class="fee-result"')[1].split("</div><!-- /fee-result -->")[0];
  assert.match(result, /data-fee="total">KD 575</);
  assert.deepEqual([...result.matchAll(/data-fee="instalment">KD (\d+)</g)].map((m) => m[1]), ["195", "190", "190"]);
});

test("the editor can change every figure on the fees page", () => {
  const config = fs.readFileSync("src/admin/config.yml", "utf8");
  assert.match(config, /file: content\/fees\.json/);
  assert.match(config, /value: fees/);
});

// Admissions pages (pageVariant: admissions, page-admissions.njk).
test("Admission Process keeps the usual opening: banner title, then the text card beside its photo", () => {
  const page = main("admission-process");
  assert.match(page, /class="page page--admissions page--standard page--banner"/);
  assert.match(page, /class="page-masthead"[\s\S]*?<h1 id="page-title"[^>]*>Admission Process<\/h1>/);
  assert.match(page, /class="ds-intro__grid page-pair"[\s\S]*?student-article-magazine\.jpg/);
  assert.doesNotMatch(page, /adm-hero|adm-facts|page-photo/);
  assert.doesNotMatch(page, /adm-bar/);
});

test("Admission Process shows all seven stages open, ending in a card to register or enquire", () => {
  const page = main("admission-process");
  assert.equal([...page.matchAll(/class="adm-journey__step"/g)].length, 7);
  assert.doesNotMatch(page, /data-steps|page-steps__trigger/);
  const cta = page.match(/class="adm-journey__cta"[\s\S]*?<\/ol>/)[0];
  assert.match(cta, /href="https:\/\/aiis\.schoolmanageronline\.com"/);
  assert.match(cta, /href="\/inquire\/"/);
});

test("Admission Process has a tick-off list of documents and keeps the school's facts", () => {
  const page = main("admission-process");
  assert.equal([...page.matchAll(/<input type="checkbox"/g)].length, 6);
  for (const words of ["April to March", "September to June", "completed 2.5 years", "three years by 15 March", "aged 3 to 15",
    "School fees are non-refundable once paid", "7:15 am &ndash; 11:30 am", "7:15 am &ndash; 1:30 pm", "air-conditioned bus transport"]) {
    assert.ok(page.includes(words) || page.includes(words.replace("&ndash;", "–")), words);
  }
  assert.doesNotMatch(page, /style="text-align/);
});

test("the documents are tiles with their own icons beside a progress tracker", () => {
  const section = main("admission-process").match(/<section class="adm-section adm-section--checklist"[\s\S]*?<\/section>/)[0];
  const icons = [...section.matchAll(/class="adm-doc__icon"[\s\S]*?list-icons\.svg#([a-z]+)/g)].map((m) => m[1]);
  assert.deepEqual(icons, ["cross", "form", "certificate", "id", "cake", "camera"]);
  assert.match(section, /data-docs[\s\S]*?of 6 ready[\s\S]*?data-docs-message/);
  assert.match(section, /href="https:\/\/aiis\.schoolmanageronline\.com"/);
  assert.match(section, /<button type="button" class="adm-docs__reset" hidden>/);
  assert.doesNotMatch(section, /adm-cutout/);
});

test("the fee policy is two cards, the missed-deadline one showing what happens next", () => {
  const section = main("admission-process").match(/<section class="adm-section adm-section--policy"[\s\S]*?<\/section>/)[0];
  const cards = section.split('class="adm-policy__card"').slice(1);
  assert.equal(cards.length, 2);
  assert.match(cards[0], /School fees are non-refundable once paid/);
  assert.doesNotMatch(cards[0], /adm-policy__flow/);
  assert.match(cards[1], /temporary removal from school rolls[\s\S]*?<ol class="adm-policy__flow">/);
  assert.equal([...cards[1].split("adm-policy__flow")[1].split("</ol>")[0].matchAll(/<li/g)].length, 4);
  assert.match(section, /href="\/fees-schedules\/"/);
});

const sectionOf = (page, kind) => [...page.matchAll(new RegExp(`<section class="adm-section adm-section--${kind}"[\\s\\S]*?</section>`, "g"))].map((m) => m[0]);
const count = (text, pattern) => [...text.matchAll(pattern)].length;
const OTHERS = { "how-to-apply": "play-area.jpg", inquire: null, // a form sits where its photo would
 "visit-campus": "classrooms.jpg", "admissions-events": "assembly.jpg" };

test("the other Admissions pages open the same way and show no unfinished notes", () => {
  for (const [slug, photo] of Object.entries(OTHERS)) {
    const page = main(slug);
    assert.match(page, /class="page page--admissions page--standard page--banner"/, slug);
    if (photo) assert.match(page, new RegExp(`class="ds-intro__grid page-pair"[\\s\\S]*?${photo.replace(".", "\\.")}`), slug);
    assert.doesNotMatch(page, /\[AIIS to|adm-bar/, slug);
    // the notes stay in the content file, for the school to fill in
    assert.match(fs.readFileSync(`content/pages/${slug}.md`, "utf8"), /\[AIIS to/, slug);
  }
});

test("How to Apply: five steps and a register card, the documents tracker, then ways to ask", () => {
  const page = main("how-to-apply");
  assert.equal(count(page, /class="adm-journey__step"/g), 5);
  assert.match(page, /class="adm-journey__cta"[\s\S]*?aiis\.schoolmanageronline\.com/);
  assert.equal(count(sectionOf(page, "checklist")[0], /<input type="checkbox"/g), 6);
  assert.equal(count(sectionOf(page, "contact")[0], /class="adm-action"/g), 3);
  for (const words of ["completed 2.5 years", "three years by 15 March", "September to June", "so you can plan before you apply"]) assert.ok(page.includes(words), words);
  assert.doesNotMatch(page, /Application deadline|Assessment dates:/); // labels whose answer is still missing
});

test("Admission Enquiry: four stages, then buttons to call, email or register", () => {
  const page = main("inquire");
  assert.equal(count(page, /class="adm-journey__step"/g), 4);
  const contact = sectionOf(page, "contact")[0];
  for (const href of ['href="tel:+96555195455"', 'href="mailto:info@aiiskwt.com"', 'href="https://aiis.schoolmanageronline.com"']) assert.ok(contact.includes(href), href);
  assert.match(page, /href="#enquiry-form"/);
  assert.doesNotMatch(contact, /page-icons|Arrange a school tour/); // the buttons are enough
  assert.doesNotMatch(page, /available here|available soon|Office hours:/);
});

test("Visit the Campus: ways to visit as cards, the day as a route, then booking and finding us", () => {
  const page = main("visit-campus");
  assert.equal(count(sectionOf(page, "cards")[0], /class="adm-tile"/g), 4);
  assert.match(page, /<ol class="adm-route">/);
  assert.equal(count(page.split('<ol class="adm-route">')[1].split("</ol>")[0], /<li/g), 4);
  assert.equal(sectionOf(page, "contact").length, 2);
  assert.ok(page.includes("Street 100, Block 1"));
  assert.doesNotMatch(page, /Parking and drop-off/);
});

test("Admissions Events: a photo card per school stage, other ways to meet, then how to register", () => {
  const page = main("admissions-events");
  const [stages, ways] = sectionOf(page, "cards");
  // the school's photo cards, as on Our History: title over the photo, description opening under it
  assert.equal(count(stages, /class="page-cards__item"/g), 3);
  assert.equal(count(stages, /<div class="ds-frame" tabindex="0">/g), 3);
  assert.doesNotMatch(stages, /adm-tile/);
  assert.equal(count(ways, /class="adm-tile"/g), 4);
  assert.equal(count(page.split('<ol class="adm-route">')[1].split("</ol>")[0], /<li/g), 4);
  assert.equal(sectionOf(page, "contact").length, 1);
});

test("Admission Enquiry opens with a three-step form where the photo was", () => {
  const page = main("inquire");
  const opening = page.match(/<section class="page-intro[\s\S]*?<\/section>/)[0];
  assert.match(opening, /class="ds-intro__grid page-pair"[\s\S]*?<form class="adm-form" id="enquiry-form" data-enquiry data-to="amalbiju@stellareducation\.com"/);
  assert.doesNotMatch(opening, /open-ground\.jpg|ds-frame/);
  // without scripts the whole form shows and hands itself to the visitor's mail app
  assert.match(opening, /action="mailto:amalbiju@stellareducation\.com" method="post" enctype="text\/plain"/);
  assert.equal(count(opening, /<fieldset data-step/g), 3);
  for (const name of ["child", "dob", "current", "grade", "curriculum", "parent", "phone", "email", "message"]) assert.match(opening, new RegExp(`name="${name}"`), name);
  assert.equal(count(opening, /type="radio" name="curriculum"/g), 3);
  for (const grade of ["Pre-KG", "LKG", "UKG", "Grade 1", "Grade 12"]) assert.ok(opening.includes(`>${grade}</option>`), grade);
});

// School Life: every page in that menu.
const LIFE = ["clubs", "student-article-magazine", "health-wellness", "after-school-activities", "achievements", "celebrations", "assembly",
  "aspire-indian-international-school-timings", "special-assemblies", "parent-life", "calendar", "school-anthem"];

test("School Life pages are marked as such, and other pages are not", () => {
  for (const slug of LIFE) assert.match(main(slug), /class="page [^"]*page--life/, slug);
  assert.doesNotMatch(main("kindergarten-school"), /page--life/);
});

test("School Life pages never show the school's private \"AIIS to confirm\" notes, or what is left of a line that was only one", () => {
  for (const slug of LIFE) assert.doesNotMatch(main(slug), /AIIS to (confirm|link|supply)/, slug);
  assert.doesNotMatch(main("parent-life"), /Parent association:\s*</);
});

test("a heading's highlighted word never wraps away from the punctuation after it", () => {
  assert.match(main("celebrations"), /<span style="white-space:nowrap"><span class="hl">milestones<\/span>,<\/span>/);
});

test("a wide section photo gets the same notched frame as the others", () => {
  assert.match(main("assembly"), /page-section__wide[\s\S]*?<div class="ds-frame"><figure class="tp ds-frame__photo">[\s\S]*?class="plus"/);
});

test("Parent Life: the opening, the journey split, two lists side by side, events and the ways to get involved", () => {
  const page = main("parent-life");
  assert.match(page, /class="page page--family page--life page--banner"/);
  const order = [...page.matchAll(/<section class="(family-[a-z]+|page-section[^"]*)"/g)].map((m) => m[1]);
  const split = "page-section page-section--flip"; // the flipped split is the one with its photo on the left
  assert.deepEqual(order, ["family-intro", split, "family-lists", split, "family-join"]);
  assert.equal([...page.matchAll(/class="family-col"/g)].length, 2);
  assert.equal([...page.matchAll(/class="family-item"/g)].length, 6);
  assert.equal([...page.matchAll(/class="family-join__item"/g)].length, 1); // the other three are still only notes to the school
  assert.match(page, /<a class="large-button" href="\/contact"/);
  assert.doesNotMatch(page, /list-icons\.svg#star|AIIS to/); // every item has a matching icon, and no note to the school shows
  for (const words of [/Starting at a new school/, /Joining AIIS begins/, /Good communication is the heart/, /From the morning bus/, /Parents are welcome/, /Strong schools grow/]) assert.match(page, words);
  assert.equal([...page.matchAll(/class="ds-frame"/g)].length, 3); // all three photos, each in the notched frame
});

const calendarData = () => JSON.parse(fs.readFileSync("content/calendar.json", "utf8"));

test("School Calendar: a toolbar, a grid for every month and every date in the list", () => {
  const page = main("calendar");
  assert.match(page, /class="page page--calendar page--standard page--life page--banner"/);
  for (const view of ["month", "list", "terms"]) assert.match(page, new RegExp(`data-cal-view="${view}"`), view);
  const months = [...page.matchAll(/class="cal-month" data-month="(\d{4}-\d{2})"/g)].map((m) => m[1]);
  assert.ok(months.includes("2026-12"));
  assert.deepEqual(months, [...months].sort());
  const december = page.split('data-month="2026-12"')[1].split("</table>")[0];
  assert.equal([...december.matchAll(/<th scope="col"/g)].length, 7);
  assert.equal([...december.matchAll(/<td data-date="2026-12-\d\d"/g)].length, 31);
  const list = page.split('class="cal-list"')[1].split('class="cal-terms"')[0];
  assert.equal([...list.matchAll(/class="cal-entry /g)].length, calendarData().events.length);
});

test("School Calendar: the key dates marked in the editor become cards, and the terms are listed", () => {
  const page = main("calendar");
  const { events, terms, upcomingHeading } = calendarData();
  assert.equal([...page.matchAll(/class="cal-card /g)].length, events.filter((e) => e.key).length);
  assert.ok(page.includes(upcomingHeading));
  assert.equal([...page.matchAll(/class="cal-term"/g)].length, terms.length);
});

test("School Calendar: every event in the month grid has details for its hover card", () => {
  const page = main("calendar");
  assert.match(page, /<div class="cal-tip" id="cal-tip" role="tooltip" data-cal-tip>/);
  assert.doesNotMatch(page, /<dialog/);
  const details = [...page.matchAll(/<template data-cal-detail="(\d+)">/g)].map((m) => m[1]);
  assert.equal(details.length, calendarData().events.length);
  const opened = [...page.matchAll(/data-cal-(?:open|day)="([\d ]+)"/g)].flatMap((m) => m[1].trim().split(" "));
  assert.ok(opened.length);
  assert.deepEqual(opened.filter((id) => !details.includes(id)), []);
  assert.match(page, /<button type="button" class="cal-chip /);
  assert.match(page, /Science &amp; Art Fair/);
});

test("School Calendar: the questions are the navy band with a round icon for each point", () => {
  const band = main("calendar").split('<section class="page-band page-band--navy"')[1];
  assert.ok(band, "no navy band");
  assert.match(band.split(">")[0], /aria-label="Questions about a date\?"/);
  assert.equal([...band.split("</section>")[0].matchAll(/class="page-icons__item/g)].length, 4);
});

test("School Anthem carries the school's own page: its letterhead lines and the anthem in three verses of four lines", () => {
  const page = main("school-anthem");
  for (const line of ["ASPIRE INDIAN INTERNATIONAL SCHOOL", "KUWAIT", "Affiliated to CBSE / Cambridge IGCSE", "IGNITING YOUNG MINDS", "SCHOOL ANTHEM"]) {
    assert.ok(page.includes(`>${line}<`), line);
  }
  const verses = [...page.split('<div class="anthem">')[1].split("</div>")[0].matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
  assert.equal(verses.length, 3);
  for (const verse of verses) assert.equal(verse.split("<br>").length, 4);
});

test("School Anthem keeps the video and letterhead on one side and the lyrics on the other", () => {
  const page = main("school-anthem");
  const stick = page.split('class="anthem-stick')[1].split('class="anthem-lyrics')[0];
  assert.match(stick, /<iframe src="https:\/\/www\.youtube\.com\/embed\/6OMXs7MtTV4"[^>]*title="[^"]+"/);
  assert.match(stick, /class="anthem-lock[\s\S]*class="anthem-school"/);
  assert.match(page.split('class="anthem-lyrics')[1], /class="anthem-title"[\s\S]*class="anthem"/);
  assert.doesNotMatch(page, /<img src="\/assets\/photos/);
});

test("every Amenities page has the highlight card beside the opening and its row of cards", () => {
  const cards = { classrooms: 4, auditorium: 4, "open-ground": 4, "swimming-pool": 3, gymnasium: 4, "play-area": 4, badminton: 4, cricket: 4, "basket-ball": 4, soccer: 4 };
  const symbols = fs.readFileSync("src/assets/art/list-icons.svg", "utf8");
  for (const [slug, count] of Object.entries(cards)) {
    const page = main(slug);
    assert.match(page, /class="page page--amenity page--banner"/, slug);
    assert.match(page, /<aside class="amen-note"/, slug);
    assert.equal([...page.matchAll(/class="amen-card"/g)].length, count, slug);
    for (const [, id] of page.matchAll(/list-icons\.svg#([a-z-]+)/g)) assert.ok(symbols.includes(`id="${id}"`), `${slug} ${id}`);
  }
  assert.match(main("swimming-pool"), /qualified, trained lifeguard/);
  for (const slug of ["classrooms", "auditorium", "open-ground", "play-area"]) assert.match(main(slug), /class="amen-photo"/, slug);
});

// Community pages (pageVariant: community, page-community.njk).
const COMMUNITY = ["das-trailblazer", "csr-reports", "mandatory-public-disclosure"];
const communityOrder = (page) => [...page.matchAll(/<section class="(community-[a-z]+|family-join)/g)].map((m) => m[1]);

test("the Community pages have their own layout and end in a box with the next step", () => {
  for (const slug of COMMUNITY) {
    const page = main(slug);
    assert.match(page, /class="page page--community page--banner"/, slug);
    assert.equal(communityOrder(page).at(-1), "family-join", slug);
    assert.doesNotMatch(page, /AIIS to |list-icons\.svg#star"|###/, slug);
  }
});

test("Events: the three disciplines, the poster shown whole, and the launch weekend in figures", () => {
  const page = main("das-trailblazer");
  assert.deepEqual(communityOrder(page), ["community-intro", "community-story", "community-figures", "family-join"]);
  assert.equal(count(page, /class="community-tile"/g), 3);
  assert.deepEqual([...page.matchAll(/class="community-figure"><b>([^<]+)<\/b>/g)].map((m) => m[1]), ["250+", "KG&ndash;12"]);
  for (const words of ["dedicated creative-arts and sports programme", "Mr. Sibi", "well over 250 participants", "contact the academy directly"]) assert.ok(page.includes(words), words);
  assert.match(page, /<a class="large-button" href="\/contact"/);
});

test("CSR Reports: a cover for each year, each asking the school office for a copy by email", () => {
  const page = main("csr-reports");
  assert.deepEqual(communityOrder(page), ["community-intro", "community-report", "community-goals", "community-chapters", "community-reader", "community-covers", "family-join"]);
  assert.deepEqual([...page.matchAll(/class="community-cover__year">([^<]+)</g)].map((m) => m[1].replace("&ndash;", "–")),
    ["2023–2024", "2022–2023", "2021–2022", "2020–2021"]);
  assert.equal(count(page, /<a class="community-cover" href="mailto:info@aiiskwt\.com\?subject=CSR%20Report%20[^"]+"/g), 4);
  assert.match(page, /available from the school office on request/);
});

test("CSR Reports has no opening heading, words or photo: the report itself goes there", () => {
  const page = main("csr-reports");
  assert.doesNotMatch(page, /Responsibility across|student-article-magazine|community-split/);
  const [, file] = page.match(/data-flipbook data-src="(\/assets\/docs\/[^"#]+\.pdf)"/);
  assert.ok(fs.existsSync(`src${file}`));
});

test("the report is read as a book: it has the controls, a plain link for anyone the book cannot serve, and the PDF library is built with the site", () => {
  const page = main("csr-reports");
  assert.doesNotMatch(page, /<iframe/);
  for (const action of ["first", "prev", "next", "last", "thumbs", "zoom-out", "zoom-in", "full"]) assert.match(page, new RegExp(`data-flip="${action}"`), action);
  assert.match(page, /<a class="flipbook__fallback" href="\/assets\/docs\/[^"]+\.pdf">/);
  assert.match(page, /<input class="flipbook__number" type="number" min="1"/);
  for (const file of ["pdf.min.mjs", "pdf.worker.min.mjs", "standard_fonts", "cmaps"]) assert.ok(fs.existsSync(path.join(out, "js", "vendor", "pdfjs", file)), file);
});

test("CSR Reports showcases the latest report: its goals and a card for every chapter, each opening at its page", () => {
  const page = main("csr-reports");
  assert.equal(count(page, /class="community-goal"/g), 5);
  assert.deepEqual([...page.matchAll(/class="community-chapter" href="\/assets\/docs\/[^"#]+\.pdf#page=(\d+)" data-report-page="\1"/g)].map((m) => Number(m[1])),
    [4, 6, 9, 19, 33, 39, 71, 74]);
  for (const [, src] of page.matchAll(/<img src="(\/assets\/docs\/[^"]+)"/g)) assert.ok(fs.existsSync(`src${src}`), src);
  assert.match(page, /<a class="large-button" href="\/assets\/docs\/[^"]+\.pdf" data-report-page="1">/);
});

test("a PDF block shows the file in the page with a button to open it, and nothing until there is a file", async () => {
  const { default: nunjucks } = await import("nunjucks");
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader("src/_includes"), { autoescape: true });
  env.addFilter("escapeHtml", (s) => String(s));
  env.addFilter("markdownInline", (s) => String(s));
  const render = (block) => env.renderString('{% from "page-blocks.njk" import renderBlock %}{{ renderBlock(b) }}', { b: block });
  const html = render({ type: "pdf", title: "CSR Report 2023–2024", file: "/assets/docs/report.pdf" });
  assert.match(html, /<iframe class="page-pdf__view" src="\/assets\/docs\/report\.pdf[^"]*" title="CSR Report 2023–2024"/);
  assert.match(html, /<a class="large-button" href="\/assets\/docs\/report\.pdf"/);
  assert.equal(render({ type: "pdf", title: "No file yet" }).trim(), "");
});

test("Mandatory Public Disclosure: the school's particulars, then every document under a heading", () => {
  const page = main("mandatory-public-disclosure");
  assert.deepEqual(communityOrder(page), ["community-intro", "community-register", "family-join"]);
  assert.equal(count(page, /class="community-fact"/g), 7);
  for (const words of ["6630261", "90312", "Dr. Geetika Ahuja", 'href="mailto:info@aiiskwt.com"', 'href="tel:+96555195455"']) assert.ok(page.includes(words), words);
  assert.equal(count(page, /class="community-group"/g), 5);
  assert.equal(count(page, /class="community-doc"/g), 17);
  for (const href of ["/fees-schedules", "/calendar"]) assert.ok(page.includes(`<a href="${href}">`), href);
  assert.equal(count(page, /class="ds-frame"/g), 2); // both of the page's photos
});

test("Gallery: a filter for each album and every photo linking to its full-size file, the albums mixed under All", () => {
  const page = main("gallery");
  const filters = [...page.matchAll(/data-filter="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(filters, ["all", "album-1", "album-2", "album-3", "album-4"]);
  const photos = [...page.matchAll(/<li class="gallery__item" data-album="(album-\d)"[^>]*>\s*<a href="([^"]+)"[^>]*>\s*<img src="([^"]+)" alt="([^"]+)"/g)];
  assert.ok(photos.length >= 24, String(photos.length));
  assert.deepEqual(photos.slice(0, 4).map((m) => m[1]), ["album-1", "album-2", "album-3", "album-4"]);
  for (const [, , href, src] of photos) { assert.equal(href, src); assert.ok(fs.existsSync(`src${src}`), src); }
  assert.equal(new Set(photos.map((m) => m[3])).size, photos.length, "no photo is shown twice");
  assert.match(page, /<dialog class="lightbox"/);
});

test("the Gallery quick link opens the gallery", () => {
  assert.match(html("gallery"), /href="\/gallery"/);
  assert.doesNotMatch(html("gallery"), /href="\/web\/gallery"/);
});

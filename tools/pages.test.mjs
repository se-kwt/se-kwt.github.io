// Inner-page template: builds the site once into a temporary folder and checks the markup.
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
  assert.equal(slugs.length, 48);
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
  assert.match(main("assembly"), /class="page-photo"/);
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

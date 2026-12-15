// The editor preview (src/admin/site-preview.js) must draw every page exactly as the site build does.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import MarkdownIt from "markdown-it";
import nunjucks from "nunjucks";
import matter from "gray-matter";
import { createSitePreview } from "../src/admin/site-preview.js";
import { editablePieces, mark, unmark } from "../src/admin/inline-edit.js";

let out, data, preview;
const built = (slug) => fs.readFileSync(path.join(out, slug, "index.html"), "utf8");
const main = (html) => html.slice(html.indexOf("<main"), html.indexOf("</main>")).replace(/\s+/g, " ");
const frontMatter = (slug) => matter(fs.readFileSync(`content/pages/${slug}.md`, "utf8")).data;
const slugs = () => fs.readdirSync("content/pages").filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));

before(() => {
  out = fs.mkdtempSync(path.join(os.tmpdir(), "aiis-preview-"));
  execFileSync("npx", ["eleventy", `--output=${out}`, "--quiet"], { stdio: "pipe" });
  data = JSON.parse(fs.readFileSync(path.join(out, "admin/site-data.json"), "utf8"));
  preview = createSitePreview({ nunjucks, markdownIt: new MarkdownIt({ html: true, typographer: true }), data });
});
after(() => fs.rmSync(out, { recursive: true, force: true }));

test("every inner page previews exactly as the site builds it", () => {
  const different = slugs().filter((slug) => main(preview.render(slug, frontMatter(slug))) !== main(built(slug)));
  assert.deepEqual(different, []);
});

test("Home and Our Story preview exactly as the site builds them", () => {
  assert.equal(main(preview.render("homepage", data.homepage)), main(built("")));
  assert.equal(main(preview.render("our-story", data.ourStory)), main(built("our-story")));
});

test("the fee figures and calendar dates preview on their own pages", () => {
  assert.equal(main(preview.render("fee-figures", data.fees)), main(built("fees-schedules")));
  assert.equal(main(preview.render("calendar-dates", data.calendar)), main(built("calendar")));
});

test("adding IGCSE classes puts both curricula in the finder and the tables", () => {
  const igcse = { instalmentDates: ["1 September", "1 December", "1 March"], classes: [{ name: "Year 1", first: 3, second: 2, third: 1 }] };
  const page = preview.render("fee-figures", { ...data.fees, igcse });
  assert.equal([...page.matchAll(/name="fee-curriculum"/g)].length, 2);
  assert.deepEqual([...page.matchAll(/role="tab" id="tab-(?:cbse|igcse)"[^>]*>([^<]+)/g)].map((m) => m[1]), ["CBSE", "IGCSE"]);
});

test("the fee finder lists what each curriculum's fee leaves out", () => {
  const fees = { ...data.fees, notIncluded: ["Books", "Uniform", "CBSE board exam fees"], igcse: { ...data.fees.igcse, notIncluded: ["Books", "Uniform"] } };
  const page = preview.render("fee-figures", fees);
  const lists = [...page.matchAll(/data-excluded="(\w+)"[\s\S]*?<ul>([\s\S]*?)<\/ul>/g)].map((m) => [m[1], [...m[2].matchAll(/<li>([^<]+)/g)].map((li) => li[1])]);
  assert.deepEqual(lists, [["cbse", fees.notIncluded], ["igcse", fees.igcse.notIncluded]]);
  assert.doesNotMatch(preview.render("fee-figures", { ...data.fees, notIncluded: [], igcse: { ...data.fees.igcse, notIncluded: [] } }), /data-excluded/); // an empty list shows nothing
});

test("the tags used to trace words back to their fields leave every page as it was", () => {
  const md = new MarkdownIt({ html: true, typographer: true });
  const entries = [...slugs().map((slug) => [slug, frontMatter(slug), slug]), ["homepage", data.homepage, ""], ["our-story", data.ourStory, "our-story"],
    ["fee-figures", data.fees, "fees-schedules"], ["calendar-dates", data.calendar, "calendar"]];
  const different = entries.filter(([name, entry, slug]) =>
    unmark(main(preview.render(name, mark(entry, editablePieces(entry, md))))) !== main(built(slug))).map(([name]) => name);
  assert.deepEqual(different, []);
});

// No page on the site ends on a photo at the moment, so this tries one on the Assembly page.
test("a wide section photo gets the same notched frame as the others", () => {
  const fields = frontMatter("assembly");
  const photo = { type: "image", description: "A photo", src: "/assets/photos/pages/auditorium.jpg" };
  const page = main(preview.render("assembly", { ...fields, blocks: [...fields.blocks, photo] }));
  assert.match(page, /page-section__wide[\s\S]*?<div class="ds-frame"><figure class="tp ds-frame__photo">[\s\S]*?class="plus"/);
});

test("an unsaved change shows in the preview", () => {
  const fields = { ...frontMatter("assembly"), title: "Morning Assembly" };
  assert.match(preview.render("assembly", fields), /Morning Assembly/);
});

test("a page with its optional parts left empty still previews", () => {
  assert.match(preview.render("assembly", { title: "Empty page" }), /Empty page/);
});

test("the editor offers a preview for every file it can edit on a page", () => {
  const config = fs.readFileSync("src/admin/config.yml", "utf8");
  const script = fs.readFileSync("src/admin/preview.js", "utf8");
  for (const [, slug] of config.matchAll(/file: content\/pages\/([a-z0-9-]+)\.md/g)) assert.ok(script.includes(`"${slug}"`), slug);
});

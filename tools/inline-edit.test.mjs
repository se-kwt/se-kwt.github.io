// Typing on the preview (src/admin/inline-edit.js): finding the words that can be edited and rewriting only those.
import { test } from "node:test";
import assert from "node:assert/strict";
import MarkdownIt from "markdown-it";
import { editablePieces, mark, rewrite, serialize, unmark } from "../src/admin/inline-edit.js";

const md = new MarkdownIt({ html: true, typographer: true });
const pieces = (data) => editablePieces(data, md);
const find = (list, text) => list.find((p) => p.text === text);
const change = (data, text, replacement) => {
  const list = pieces(data);
  const piece = find(list, text);
  assert.ok(piece, `no editable "${text}" in ${list.map((p) => p.text)}`);
  return rewrite(list, piece, replacement);
};

test("a plain field is rewritten whole", () => {
  assert.equal(change({ title: "Kindergarten" }, "Kindergarten", "Early Years"), "Early Years");
});

test("only the edited paragraph, heading or list line of a text block changes", () => {
  const data = { blocks: [{ type: "richtext", body: "## Why AIIS\n\nChildren learn **by doing**.\n\n- One\n- Two" }] };
  assert.deepEqual(pieces(data).map((p) => p.text), ["Why AIIS", "Children learn by doing.", "One", "Two"]);
  assert.deepEqual(find(pieces(data), "Two").path, ["blocks", 0, "body"]);
  assert.equal(change(data, "Why AIIS", "Why us"), "## Why us\n\nChildren learn **by doing**.\n\n- One\n- Two");
  assert.equal(change(data, "Two", "Three"), "## Why AIIS\n\nChildren learn **by doing**.\n\n- One\n- Three");
});

test("a paragraph typed over two lines is replaced as one", () => {
  assert.equal(change({ body: "Before.\n\n  First line\n  second line.\n\nAfter." }, "First line second line.", "New."), "Before.\n\n  New.\n\nAfter.");
});

test("two edits in the same block keep each other", () => {
  const list = pieces({ body: "Alpha\n\nBeta\n\nGamma" });
  assert.equal(rewrite(list, find(list, "Alpha"), "A much longer opening"), "A much longer opening\n\nBeta\n\nGamma");
  assert.equal(rewrite(list, find(list, "Gamma"), "G"), "A much longer opening\n\nBeta\n\nG");
  assert.equal(rewrite(list, find(list, "Alpha"), "A"), "A\n\nBeta\n\nG");
});

test("table cells with the same words are told apart", () => {
  const data = { body: "| A | B |\n|---|---|\n| Yes | Yes |" };
  const list = pieces(data).filter((p) => p.text === "Yes");
  assert.equal(list.length, 2);
  assert.equal(rewrite(list, list[1], "No"), "| A | B |\n|---|---|\n| Yes | No |");
});

test("words in hand-written HTML change without touching the tags", () => {
  const body = '<ul class="x">\n<li>Swimming</li>\n<li><strong>Art</strong> and craft</li>\n</ul>';
  assert.equal(change({ body }, "Swimming", "Diving"), body.replace("Swimming", "Diving"));
  assert.equal(change({ body }, "and craft", "and design"), body.replace("and craft", "and design"));
});

test("links, photos and settings are not offered as text", () => {
  const data = { pageVariant: "fees", blocks: [{ type: "buttons", items: [{ label: "Apply", link: "/inquire/" }] }, { type: "image", src: "/assets/a.jpg", description: "A class" }], heroImage: { src: "/assets/b.jpg" }, headIntroComment: false };
  assert.deepEqual(pieces(data).map((p) => p.text), ["Apply", "A class"]);
});

test("==marks== around words are not part of what is read on the page", () => {
  assert.equal(pieces({ lead: "Learning ==starts== here" })[0].text, "Learning starts here");
});

test("each run of words is tagged before its first letter, outside the notation around it", () => {
  const data = { blocks: [{ type: "richtext", body: "## ==Why== us\n\n&ldquo;Quoted&rdquo; [link](/a/)\n\n**Bold**" }] };
  const list = pieces(data);
  const marked = mark(data, list);
  const body = marked.blocks[0].body;
  assert.equal(unmark(body), data.blocks[0].body);
  assert.match(body, /^## ==[\ue100-\uf8ff]Why==/);
  assert.match(body, /&ldquo;[\ue100-\uf8ff]Quoted/);
  assert.match(body, /\*\*[\ue100-\uf8ff]Bold\*\*/);
  assert.equal(marked.blocks[0].type, "richtext");
  assert.equal(data.blocks[0].body.includes("\ue100"), false, "the entry itself is left alone");
});

test("headings can be typed on; the head settings of a page cannot", () => {
  const found = pieces({ heading: "Main heading", headline: { text: "News" }, headTitle: "Tab title", headIntroComment: "note", headingDataK: "hook" });
  assert.deepEqual(found.map((piece) => piece.text), ["Main heading", "News"]);
});

test("italics, links and underlining around a whole run stay where they are", () => {
  const found = pieces({ a: "<em>&ldquo;Every child&rdquo;</em>", b: "[Explore our classrooms](/classrooms)", c: "==Learning==", d: "**one** and **two**" });
  assert.deepEqual(found.map((piece) => piece.value.slice(piece.start, piece.end)), ["&ldquo;Every child&rdquo;", "Explore our classrooms", "Learning", "**one** and **two**"]);
});

test("a note for the school is left out of the run, and the whole is remembered for pages that show it", () => {
  const [piece, ...rest] = pieces({ text: "Check the dates [AIIS to confirm: when]." });
  assert.equal(piece.text, "Check the dates");
  assert.equal(piece.whole.text, "Check the dates [AIIS to confirm: when].");
  assert.deepEqual(rest, []);
  assert.deepEqual(pieces({ text: "[AIIS to confirm: office email]" }).map((found) => found.text), ["[AIIS to confirm: office email]"]);
});

test("a line the page shows as a heading and a list, or a title and years, is edited in parts", () => {
  const groups = pieces({ blocks: [{ type: "points", style: "groups", items: ["Core: Mathematics, English"] }] });
  assert.deepEqual(groups.map((piece) => piece.text), ["Core", "Mathematics", "English"]);
  assert.equal(rewrite(groups, groups[1], "Maths"), "Core: Maths, English");
  assert.equal(rewrite(groups, groups[2], "Hindi"), "Core: Maths, Hindi");
  const covers = pieces({ blocks: [{ type: "points", items: ["CSR Report 2023–2024"] }] });
  assert.deepEqual(covers.map((piece) => piece.text), ["CSR Report", "2023-2024"]);
});

test("words kept under start and end are edited; dates are not", () => {
  const found = pieces({ line: { start: "Rooted", end: "Tomorrow." }, event: { start: "2026-04-01", end: "2026-04-02" } });
  assert.deepEqual(found.map((piece) => piece.text), ["Rooted", "Tomorrow."]);
});

test("a link typed around is saved the way the field already writes links", () => {
  const link = { nodeType: 1, tagName: "A", attributes: [{ name: "href", value: "/visit-campus" }], getAttribute: () => "/visit-campus", classList: { contains: () => false }, childNodes: [{ nodeType: 3, nodeValue: "visit" }] };
  const paragraph = { childNodes: [{ nodeType: 3, nodeValue: "Our " }, link, { nodeType: 3, nodeValue: " page" }] };
  assert.equal(serialize(paragraph, "Our [visit](/visit-campus) page"), "Our [visit](/visit-campus) page");
  assert.equal(serialize(paragraph, 'Our <a href="/visit-campus">visit</a> page'), 'Our <a href="/visit-campus">visit</a> page');
  assert.equal(serialize(paragraph, "Our page", true), 'Our <a href="/visit-campus">visit</a> page');
  assert.equal(pieces({ blocks: [{ type: "richtext", raw: true, body: "<p>Words</p>" }] })[0].raw, true);
});

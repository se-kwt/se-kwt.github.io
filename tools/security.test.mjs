// Page text can be written by a CMS editor. These tests hold the lines that stop it running as script.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const outs = [];
const build = () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "aiis-security-"));
  outs.push(out);
  execFileSync("npx", ["eleventy", `--output=${out}`, "--quiet"], { stdio: "pipe" });
  return out;
};
let out;
before(() => { out = build(); });
after(() => outs.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

const pages = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".html")).map((f) => path.join(dir, f));
const policy = (html) => html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"\s*\/?>/)?.[1] || "";
const nonceOf = (html) => policy(html).match(/'nonce-([A-Za-z0-9+/=]{20,})'/)?.[1];

test("every built page only runs the scripts the build itself put there", () => {
  for (const file of pages(out)) {
    const html = fs.readFileSync(file, "utf8");
    const nonce = nonceOf(html);
    assert.ok(nonce, `${file} has no script policy`);
    const scriptPolicy = policy(html).split(";").find((part) => part.trim().startsWith("script-src"));
    assert.doesNotMatch(scriptPolicy, /'unsafe-inline'|'self'|https:/, file);
    assert.match(policy(html), /object-src 'none'/, file);
    // nothing that could act before the policy, and nothing the policy would block
    assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<script"), file);
    for (const tag of html.match(/<script\b[^>]*>/g) || []) assert.ok(tag.includes(`nonce="${nonce}"`), `${file}: ${tag}`);
    assert.doesNotMatch(html, /<[a-z][^>]*\son[a-z]+\s*=/i, `${file} has an inline handler`);
  }
});

test("each build picks a new key, so page text cannot name the next one", () => {
  const home = (dir) => fs.readFileSync(path.join(dir, "index.html"), "utf8");
  assert.notEqual(nonceOf(home(out)), nonceOf(home(build())));
});

test("the editor's preview frame runs no scripts and opens no other documents", () => {
  const source = fs.readFileSync("src/admin/preview.js", "utf8");
  assert.match(source, /script-src 'none'; object-src 'none'; frame-src https:\/\/www\.youtube\.com/);
});

test("the editor starts only after its wording and previews have registered", () => {
  // with a script policy the browser loads scripts one at a time, so an editor that starts by itself starts too early
  const html = fs.readFileSync(path.join(out, "admin", "index.html"), "utf8");
  const at = (text) => { const i = html.indexOf(text); assert.ok(i >= 0, text); return i; };
  assert.ok(at("window.CMS_MANUAL_INIT = true") < at("decap-cms.js"));
  assert.ok(at("/admin/preview.js") < at("CMS.init()"));
  assert.ok(at("CMS.registerLocale(") < at("CMS.init()"));
});

test("a page file cannot take the place of the editor or the site's own folders", async () => {
  const names = ["admin", "assets", "css", "js"];
  const made = names.map((name) => `content/pages/${name}.md`);
  assert.ok(made.every((file) => !fs.existsSync(file)));
  made.forEach((file) => fs.writeFileSync(file, "---\ntitle: x\n---\n"));
  try {
    const { default: innerPages } = await import("../src/_data/innerPages.js");
    const slugs = innerPages().map((page) => page.slug);
    for (const name of names) assert.ok(!slugs.includes(name), name);
  } finally {
    made.forEach((file) => fs.rmSync(file));
  }
});

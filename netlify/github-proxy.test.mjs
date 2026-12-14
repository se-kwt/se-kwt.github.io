import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSession } from "./lib/session.mjs";
import { handleGithub } from "./lib/github-proxy.mjs";

const SECRET = "s".repeat(32);
const ORIGIN = "https://se-kwt.github.io";
const BASE = "https://proxy.example.netlify.app/github";
const REPO = "/repos/se-kwt/se-kwt.github.io";
const HASH = "scrypt$stand-in";
const ENV = {
  ALLOWED_ORIGINS: ORIGIN,
  CMS_USERS: JSON.stringify({ mary: HASH }),
  CMS_SESSION_SECRET: SECRET,
  CMS_GITHUB_TOKEN: "github_pat_shared_key",
};
const SESSION = await createSession("mary", HASH, SECRET);

// Records what reaches GitHub; `replies` maps "METHOD /path" to a Response factory.
function github(replies = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const { pathname, search } = new URL(url);
    calls.push({
      method: init.method,
      path: pathname + search,
      auth: init.headers.get("authorization"),
      body: init.body ? new TextDecoder().decode(init.body) : null,
    });
    const reply = replies[`${init.method} ${pathname}`];
    return reply ? reply() : Response.json({ ok: true });
  };
  return { calls, fetchImpl };
}

function call(path, { method = "GET", token = SESSION, body, origin = ORIGIN, upstream = github() } = {}) {
  const headers = { origin };
  if (token) headers.authorization = `token ${token}`;
  const request = new Request(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return handleGithub(request, ENV, upstream.fetchImpl);
}

const compare = (result) => ({
  [`GET ${REPO}/compare/main...abc123`]: () => Response.json(result),
});
const move = (upstream, extra = {}) =>
  call(`${REPO}/git/refs/heads/main`, { method: "PATCH", body: { sha: "abc123", force: false, ...extra }, upstream });

test("preflight is answered for the CMS origin only", async () => {
  const ok = await call("/user", { method: "OPTIONS", token: null });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get("access-control-allow-origin"), ORIGIN);
  assert.match(ok.headers.get("access-control-allow-headers"), /authorization/i);
  assert.match(ok.headers.get("access-control-allow-methods"), /PATCH/);
  const foreign = await call("/user", { origin: "https://evil.example" });
  assert.equal(foreign.status, 403);
  assert.equal(foreign.headers.get("access-control-allow-origin"), null);
});

test("a GitHub user's own token passes through unchanged", async () => {
  const upstream = github();
  const res = await call(`${REPO}/git/trees/main:content%2Fpages?recursive=1`, { token: "gho_editor", upstream });
  assert.equal(res.status, 200);
  assert.equal(upstream.calls[0].path, `${REPO}/git/trees/main:content%2Fpages?recursive=1`);
  assert.equal(upstream.calls[0].auth, "token gho_editor");
});

test("a password session is swapped for the shared key", async () => {
  const upstream = github();
  await call(`${REPO}/branches/main`, { upstream });
  assert.equal(upstream.calls[0].auth, "token github_pat_shared_key");
});

test("no token, a bad session or another repo is refused without calling GitHub", async () => {
  for (const [path, token, status] of [
    [`${REPO}/branches/main`, null, 401],
    [`${REPO}/branches/main`, "aiis1.forged.sig", 401],
    ["/repos/se-kwt/other", SESSION, 403],
    ["/repos/se-kwt/other", "gho_editor", 403],
    [`${REPO}-evil/branches/main`, SESSION, 403],
    [`${REPO}/git/trees/main:content%2F..%2Fnetlify`, SESSION, 403],
    [`${REPO}/actions/secrets`, SESSION, 403],
  ]) {
    const upstream = github();
    const res = await call(path, { token, upstream });
    assert.equal(res.status, status, path);
    assert.equal(upstream.calls.length, 0, path);
  }
});

test("password sessions cannot use other write calls", async () => {
  for (const [method, path] of [
    ["POST", "/git/refs"],
    ["DELETE", "/git/refs/heads/main"],
    ["PATCH", "/git/refs/heads/other"],
    ["PUT", "/contents/netlify/x.js"],
    ["PATCH", ""],
  ]) {
    const upstream = github();
    const res = await call(REPO + path, { method, body: {}, upstream });
    assert.equal(res.status, 403, `${method} ${path}`);
    assert.equal(upstream.calls.length, 0);
  }
});

test("/user is answered with the signed-in username, without calling GitHub", async () => {
  const upstream = github();
  const res = await call("/user", { upstream });
  assert.deepEqual(await res.json(), { login: "mary", name: "mary", avatar_url: "" });
  assert.equal(upstream.calls.length, 0);
});

test("commits are authored as the signed-in user", async () => {
  const upstream = github();
  await call(`${REPO}/git/commits`, {
    method: "POST",
    body: { message: "m", tree: "t", parents: ["p"], author: { name: "x", email: "y" }, committer: { name: "z" } },
    upstream,
  });
  const sent = JSON.parse(upstream.calls[0].body);
  assert.deepEqual(sent.author, { name: "mary", email: "mary@cms.invalid" });
  assert.equal(sent.committer, undefined);
  assert.equal(sent.tree, "t");
});

test("trees may only hold ordinary files", async () => {
  const entry = { path: "content/site.json", mode: "100644", type: "blob", sha: "a" };
  const post = (tree, upstream) => call(`${REPO}/git/trees`, { method: "POST", body: { base_tree: "b", tree }, upstream });
  assert.equal((await post([entry], github())).status, 200);
  for (const bad of [{ mode: "120000" }, { type: "tree", mode: "040000" }, { type: "commit", mode: "160000" }]) {
    const upstream = github();
    assert.equal((await post([{ ...entry, ...bad }], upstream)).status, 403);
    assert.equal(upstream.calls.length, 0);
  }
});

test("publishing content and photos moves the branch", async () => {
  const upstream = github(compare({
    status: "ahead",
    files: [{ filename: "content/pages/a.md" }, { filename: "src/assets/photos/b.jpg" }],
  }));
  assert.equal((await move(upstream)).status, 200);
  assert.deepEqual(upstream.calls.map((c) => c.method), ["GET", "PATCH"]);
  assert.deepEqual(JSON.parse(upstream.calls[1].body), { sha: "abc123", force: false });
});

test("every folder the CMS uploads into can be published", async () => {
  const config = readFileSync(new URL("../src/admin/config.yml", import.meta.url), "utf8");
  const folders = new Set([...config.matchAll(/media_folder: "\/?([^"]+)"/g)].map((match) => match[1]));
  assert.ok(folders.size > 3, "found the upload folders");
  for (const folder of folders) {
    const upstream = github(compare({ status: "ahead", files: [{ filename: `${folder}/upload.JPG` }] }));
    assert.equal((await move(upstream)).status, 200, folder);
  }
});

test("publishing anything else is refused before the branch moves", async () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ filename: `content/${i}.md` }));
  for (const result of [
    { status: "ahead", files: [{ filename: "netlify/functions/password.mjs" }] },
    { status: "ahead", files: [{ filename: "content/a.md" }, { filename: ".github/workflows/deploy-pages.yml" }] },
    { status: "ahead", files: [{ filename: "content/x.js", previous_filename: "netlify/lib/oauth.mjs" }] },
    // files the site build would run, or serve as a web page
    { status: "ahead", files: [{ filename: "src/assets/photos/x.11ty.js" }] },
    { status: "ahead", files: [{ filename: "src/assets/docs/x.html" }] },
    { status: "ahead", files: [{ filename: "src/assets/video/x.njk" }] },
    { status: "ahead", files: [{ filename: "content/pages/x.js" }] },
    { status: "diverged", files: [{ filename: "content/a.md" }] },
    { status: "behind", files: [] },
    { status: "ahead", files: many },
    { message: "Not Found" },
  ]) {
    const upstream = github(compare(result));
    const res = await move(upstream);
    assert.equal(res.status, 403);
    assert.ok((await res.json()).message);
    assert.deepEqual(upstream.calls.map((c) => c.method), ["GET"]);
  }
});

test("files that run script when opened on their own are refused", async () => {
  // an SVG opened by its address is a document on the website's origin, where the CMS sign-in is stored
  for (const filename of ["src/assets/photos/a.svg", "src/assets/docs/A.SVG", "content/a.html", "src/assets/photos/a.xml"]) {
    const upstream = github(compare({ status: "ahead", files: [{ filename }] }));
    assert.equal((await move(upstream)).status, 403, filename);
    assert.deepEqual(upstream.calls.map((c) => c.method), ["GET"], filename);
  }
});

test("a forced branch update is refused", async () => {
  const upstream = github();
  assert.equal((await move(upstream, { force: true })).status, 403);
  assert.equal(upstream.calls.length, 0);
});

test("pagination links point back at the proxy and stay readable by the CMS", async () => {
  const upstream = github({
    [`GET ${REPO}/commits`]: () =>
      new Response("[]", {
        headers: {
          "content-type": "application/json",
          "content-encoding": "gzip",
          link: `<https://api.github.com${REPO}/commits?page=2>; rel="next"`,
        },
      }),
  });
  const res = await call(`${REPO}/commits?path=a`, { upstream });
  assert.equal(res.headers.get("link"), `<${BASE}${REPO}/commits?page=2>; rel="next"`);
  assert.match(res.headers.get("access-control-expose-headers"), /link/i);
  assert.equal(res.headers.get("content-encoding"), null);
});

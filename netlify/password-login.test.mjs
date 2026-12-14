import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "./lib/password.mjs";
import {
  createSession, normaliseUsername, parseUsers, passwordLoginEnabled, readSession,
} from "./lib/session.mjs";
import { handleAuth } from "./lib/oauth.mjs";
import { handlePassword } from "./lib/password-login.mjs";

const SECRET = "s".repeat(32);
const PROXY = "https://proxy.example.netlify.app";
const HASH = await hashPassword("correct horse battery");
const ENV = {
  GITHUB_CLIENT_ID: "client-123",
  GITHUB_CLIENT_SECRET: "secret-456",
  ALLOWED_ORIGINS: "https://se-kwt.github.io",
  CMS_USERS: JSON.stringify({ mary: HASH }),
  CMS_SESSION_SECRET: SECRET,
  CMS_GITHUB_TOKEN: "github_pat_shared_key",
};

function signIn(username, password, env = ENV) {
  return handlePassword(
    new Request(`${PROXY}/auth/password`, {
      method: "POST",
      body: new URLSearchParams({ username, password }),
    }),
    env,
  );
}

test("a hashed password verifies only against itself", async () => {
  assert.equal(await verifyPassword("correct horse battery", HASH), true);
  assert.equal(await verifyPassword("wrong horse battery", HASH), false);
  assert.ok(!HASH.includes("correct"));
  assert.notEqual(HASH, await hashPassword("correct horse battery"), "salted");
});

test("a malformed stored hash never verifies", async () => {
  for (const stored of ["", "plain", "scrypt$1$1$1$a$b", undefined]) {
    assert.equal(await verifyPassword("anything at all", stored), false);
  }
});

test("usernames are normalised and odd ones refused", () => {
  assert.equal(normaliseUsername("  Mary "), "mary");
  for (const bad of ["__proto__", "a", "has space", "", undefined]) assert.equal(normaliseUsername(bad), null);
  assert.equal(parseUsers("{}").get("__proto__"), undefined);
  assert.equal(parseUsers("{}").get("constructor"), undefined);
  assert.equal(parseUsers("not json").size, 0);
  assert.equal(parseUsers("[1]").size, 0);
});

test("a session names its user and dies on expiry, tamper, removal or password reset", async () => {
  const users = parseUsers(ENV.CMS_USERS);
  const now = Date.now();
  const token = await createSession("mary", HASH, SECRET, now);
  assert.match(token, /^aiis1\./);
  assert.deepEqual(await readSession(token, users, SECRET, now), { username: "mary" });
  assert.equal(await readSession(token, users, SECRET, now + 10 * 3600 * 1000 + 1), null);
  assert.equal(await readSession(token.slice(0, -2) + "xx", users, SECRET, now), null);
  assert.equal(await readSession(token, users, "t".repeat(32), now), null);
  assert.equal(await readSession(token, new Map(), SECRET, now), null);
  assert.equal(await readSession(token, new Map([["mary", "scrypt$other"]]), SECRET, now), null);
  assert.equal(await readSession("aiis1.garbage", users, SECRET, now), null);
});

test("password login needs users, a long secret and the shared key", () => {
  assert.equal(passwordLoginEnabled(ENV), true);
  assert.equal(passwordLoginEnabled({ ...ENV, CMS_USERS: "" }), false);
  assert.equal(passwordLoginEnabled({ ...ENV, CMS_SESSION_SECRET: "short" }), false);
  assert.equal(passwordLoginEnabled({ ...ENV, CMS_GITHUB_TOKEN: "" }), false);
});

test("auth offers both sign-ins when password login is set up", async () => {
  const res = await handleAuth(new Request(`${PROXY}/auth?provider=github`), ENV);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /href="\/auth\/github"/);
  assert.match(html, /action="\/auth\/password"/);
  assert.match(html, /type="password"/);
});

test("auth/github still goes straight to GitHub", async () => {
  const res = await handleAuth(new Request(`${PROXY}/auth/github`), ENV);
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).hostname, "github.com");
});

test("a correct password hands the CMS a session, never the shared key", async () => {
  const res = await signIn(" Mary", "correct horse battery");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /authorization:github:success/);
  assert.match(html, /aiis1\./);
  assert.ok(!html.includes(ENV.CMS_GITHUB_TOKEN));
});

test("a wrong password or unknown user gets the same refusal and no token", async () => {
  for (const [name, password] of [["mary", "nope nope nope"], ["ghost", "correct horse battery"], ["constructor", "x"]]) {
    const res = await signIn(name, password);
    assert.equal(res.status, 401);
    const html = await res.text();
    assert.match(html, /Wrong username or password/);
    assert.ok(!html.includes("aiis1."));
  }
});

test("password sign-in is closed when not set up, and only accepts POST", async () => {
  assert.equal((await signIn("mary", "correct horse battery", { ...ENV, CMS_USERS: "" })).status, 404);
  assert.equal((await handlePassword(new Request(`${PROXY}/auth/password`), ENV)).status, 405);
});

// Password users and their signed sessions. Web APIs only: this file runs in
// Node (the login function) and in Deno (the GitHub proxy edge function).

const PREFIX = "aiis1.";
const SESSION_MS = 10 * 60 * 60 * 1000;
const encoder = new TextEncoder();

export function isSessionToken(token) {
  return token.startsWith(PREFIX);
}

export function normaliseUsername(input) {
  const name = String(input ?? "").trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{1,31}$/.test(name) ? name : null;
}

// CMS_USERS is a JSON object of username -> password hash. A Map, so that a name
// such as "constructor" can only match an entry that is really in the list.
export function parseUsers(json) {
  try {
    const data = JSON.parse(json);
    if (!data || typeof data !== "object" || Array.isArray(data)) return new Map();
    return new Map(
      Object.entries(data).filter(([name, hash]) => normaliseUsername(name) === name && typeof hash === "string"),
    );
  } catch {
    return new Map();
  }
}

export function passwordLoginEnabled(env) {
  return Boolean(
    parseUsers(env.CMS_USERS).size > 0 &&
      (env.CMS_SESSION_SECRET || "").length >= 32 &&
      env.CMS_GITHUB_TOKEN,
  );
}

function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value) {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

function hmacKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

// Ties a session to the password it was made with, so a reset ends it.
async function fingerprint(storedHash) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(storedHash));
  return toBase64Url(new Uint8Array(digest).slice(0, 12));
}

export async function createSession(username, storedHash, secret, now = Date.now()) {
  const claims = { u: username, v: await fingerprint(storedHash), exp: now + SESSION_MS };
  const payload = toBase64Url(encoder.encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(payload));
  return `${PREFIX}${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function readSession(token, users, secret, now = Date.now()) {
  if (!isSessionToken(token)) return null;
  const [payload, signature, extra] = token.slice(PREFIX.length).split(".");
  if (!payload || !signature || extra !== undefined) return null;
  try {
    const signed = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      fromBase64Url(signature),
      encoder.encode(payload),
    );
    if (!signed) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    const stored = users.get(claims.u);
    if (!stored || !(claims.exp > now) || claims.v !== (await fingerprint(stored))) return null;
    return { username: claims.u };
  } catch {
    return null;
  }
}

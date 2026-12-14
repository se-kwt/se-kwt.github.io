# CMS password login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Username/password sign-in on `/admin`, alongside GitHub sign-in.

**Architecture:** The Netlify login popup offers both sign-ins. A password sign-in returns a signed session, not a GitHub key. An edge function proxies Decap's GitHub API calls: GitHub users' tokens pass through; sessions are checked and swapped for the shared key, with writes limited to content and photos.

**Tech Stack:** Netlify Functions (Node) and Edge Functions (Deno), Web Crypto, `node:crypto` scrypt, `node:test`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-14-cms-password-login-design.md`

## Global Constraints

- Repo `se-kwt/se-kwt.github.io`, branch `main`.
- GitHub sign-in behaves as today; with password env vars unset, `/auth` redirects to GitHub as before.
- New env vars: `CMS_USERS` (JSON `{"username":"scrypt$N$r$p$salt$hash"}`), `CMS_SESSION_SECRET` (32+ chars), `CMS_GITHUB_TOKEN` (fine-grained, contents read/write, this repo only).
- Session lasts 10 hours. Usernames `[a-z0-9._-]{2,32}`. Passwords 12+ characters.
- Password sessions may only publish changes under `content/` and the CMS upload folders (`src/assets/photos/`, `video/`, `docs/`).
- No database, no new paid service, no new dependency. `lib/session.mjs` and `lib/github-proxy.mjs` use Web APIs only (they run in Deno).

## Review Focus

- A crafted commit that changes `netlify/` or `.github/` (would expose the key): refused at the branch update.
- GitHub `Link` pagination headers pointing at `api.github.com`: rewritten to the proxy.
- Large photo uploads: go through an edge function, not a size-capped serverless function.
- A removed user or reset password: existing sessions stop working.
- Usernames such as `__proto__`, or capitals and spaces typed at sign-in: refused or normalised, never matched by accident.

---

### Task 1: Passwords, users, sessions

**Files:** Create `netlify/lib/password.mjs`, `netlify/lib/session.mjs`; Test `netlify/password-login.test.mjs`

**Interfaces (produces):**
- `hashPassword(password) -> Promise<string>`, `verifyPassword(password, stored) -> Promise<boolean>`
- `parseUsers(json) -> Map<string,string>`, `normaliseUsername(input) -> string|null`
- `createSession(username, storedHash, secret, now?) -> Promise<string>` (starts `aiis1.`)
- `readSession(token, users, secret, now?) -> Promise<{username}|null>`
- `passwordLoginEnabled(env) -> boolean`

- [ ] Write tests: round trip; wrong password; malformed hash; session expiry, tamper, removed user, changed hash; `__proto__`.
- [ ] `node --test netlify/password-login.test.mjs` → FAIL.
- [ ] Implement.
- [ ] Re-run → PASS.

### Task 2: Login popup

**Files:** Modify `netlify/lib/oauth.mjs`, `netlify/functions/auth.mjs`; Create `netlify/functions/password.mjs`; Test `netlify/password-login.test.mjs`, `netlify/oauth.test.mjs`

**Interfaces (produces):** `handleAuth(request, env)` (chooser, or redirect), `handlePassword(request, env) -> Response`. Paths `/auth`, `/auth/github`, `/auth/password`. `/auth/password` rate limit: 10 per 60 s per IP.

- [ ] Tests: chooser only when enabled; `/auth/github` redirects; wrong password 401 with no token; success page carries `authorization:github:success` with an `aiis1.` token and never `CMS_GITHUB_TOKEN`.
- [ ] Run → FAIL; implement; run → PASS.

### Task 3: GitHub API proxy

**Files:** Create `netlify/lib/github-proxy.mjs`, `netlify/edge-functions/github.js`; Test `netlify/github-proxy.test.mjs`

**Interfaces (produces):** `handleGithub(request, env, fetchImpl = fetch) -> Promise<Response>`, served at `/github/*`.

- [ ] Tests: CORS preflight and foreign origin; GitHub token passes through unchanged; session gets the shared key; other repos refused; `GET /user` answers with the username; commit author set to username; non-`100644` tree entry refused; branch update refused when compare shows a file outside the two folders, is not `ahead`, has 300+ files, or `force` is true; `Link` rewritten.
- [ ] Run → FAIL; implement; run → PASS.

### Task 4: Owner tool, config, docs

**Files:** Create `tools/cms-user.mjs`, `tools/cms-user.test.mjs`; Modify `src/admin/config.yml`, `netlify.toml`, `netlify/README.md`, `package.json`

**Interfaces (produces):** `addUser(existingJson, username, password) -> Promise<string>` (new `CMS_USERS` value).

- [ ] Tests: adds to empty and existing; replaces on same name; rejects short password and bad username. Run → FAIL; implement; → PASS.
- [ ] `api_root: https://aiis-cms-auth.netlify.app/github`; `npm run test:cms`; README setup steps.

### Task 5: End-to-end check

- [ ] Local harness (scratchpad) running the real handlers against a fake GitHub; in the browser: password sign-in, open a page, publish, confirm the commit and author.
- [ ] `npm run build`, `npm run test:pages`, review the diff for security.

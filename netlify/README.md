# Decap CMS login and GitHub proxy

Netlify serves no website content. It runs the two ways of signing in to the CMS
at `/admin`:

- **GitHub:** editors sign in with their own GitHub account (`/auth`,
  `/callback`, in `lib/oauth.mjs`).
- **Username and password:** for editors without a GitHub account
  (`/auth/password`, in `lib/password-login.mjs`).

The CMS sends its GitHub requests to `/github/*` (`lib/github-proxy.mjs`, an
edge function). GitHub users' tokens pass straight through. A password user holds
only a signed session; the proxy checks it and uses a shared GitHub key that
never reaches the browser. Password users can publish changes to `content/` and
pictures, videos
and PDFs (not SVG files, which can carry code) in the upload folders (`src/assets/photos/`, `video/` and `docs/`).

Run the tests with `npm run test:cms`.

## One-time setup: GitHub sign-in

1. **GitHub OAuth App** (GitHub → Settings → Developer settings → OAuth Apps → New):
   - Homepage URL: `https://se-kwt.github.io`
   - Authorization callback URL: `https://<your-netlify-site>.netlify.app/callback`
   - Generate a client secret.
2. **Netlify site** from this repo (the `netlify.toml` at the root makes it
   functions-only; no build command). Add environment variables:
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
   - `ALLOWED_ORIGINS` = `https://se-kwt.github.io` (add `,https://aiiskwt.com`
     after the custom domain cutover)
   - optional `OAUTH_SCOPE` (default `repo`)
3. In `src/admin/config.yml` set `backend.base_url` to the Netlify site URL and
   `backend.api_root` to the same URL followed by `/github`, then merge to `main`.

GitHub editors need write access to `se-kwt/se-kwt.github.io`.

## One-time setup: username and password sign-in

Until all three settings below exist, `/admin` offers GitHub sign-in only.

1. **Make the shared GitHub key.** GitHub → Settings → Developer settings →
   Personal access tokens → Fine-grained tokens → Generate new token:
   - Resource owner: the owner of the repository (`se-kwt`).
   - Repository access: *Only select repositories* → `se-kwt.github.io`.
   - Permissions: **Contents: Read and write**. Nothing else. In particular, do
     not add *Workflows*.
   - Note the expiry date: when it passes, password sign-in stops working until
     you make a new key.
2. **Make the first user.** In a terminal, in this project:

   ```bash
   node tools/cms-user.mjs
   ```

3. **In Netlify** (Site configuration → Environment variables) add:
   - `CMS_GITHUB_TOKEN`: the key from step 1
   - `CMS_USERS`: the line printed in step 2
   - `CMS_SESSION_SECRET`: the other line printed in step 2
4. **Redeploy** the Netlify site (Deploys → Trigger deploy) so the settings take
   effect.

## Adding, removing and resetting users

Copy the current `CMS_USERS` value from Netlify, run `node tools/cms-user.mjs`,
paste the new line back into Netlify, and redeploy. Removing a user or changing
their password also signs them out.

If a key or secret may have leaked: delete the GitHub token and make a new one,
and change `CMS_SESSION_SECRET` (this signs every password user out).

## Security notes

- Page text comes from editors, so it must never run as script (the sign-in is
  stored on the website's own address). Each build gives its own scripts a new
  random key and tells the browser to run nothing else; the editor's preview runs
  no scripts at all. A new `<script>` needs `nonce="{{ cspNonce }}"`, and inline
  `onclick`-style attributes do not work. `npm run dev` leaves this off;
  `tools/security.test.mjs` checks the real build.
- Passwords are stored only as salted scrypt hashes; usernames are 2 to 32
  characters and passwords at least 12.
- Sign-in attempts are limited to 10 a minute per address.
- A password session lasts 10 hours and is signed with `CMS_SESSION_SECRET`.
- A password user's saves record their username as the commit author.
- GitHub sign-in: `state` is random per login and checked against an HttpOnly
  cookie (CSRF), and the token is only `postMessage`d to an origin listed in
  `ALLOWED_ORIGINS`.

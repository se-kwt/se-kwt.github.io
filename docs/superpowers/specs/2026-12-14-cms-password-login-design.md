# CMS: username and password sign-in alongside GitHub

Size: a small change. Status: approved and built.

## Intent

Let people without a GitHub account edit the site at `/admin`. GitHub sign-in
keeps working.

## Goals, non-goals, anti-goals

- Goal: one sign-in window offering "Sign in with GitHub" or username and password.
- Goal: the site owner adds and removes password users in Netlify's settings.
- Non-goal: self-service sign-up, password reset, roles, a user-management screen.
- Anti-goal: password users ever receiving a GitHub key in their browser.

## Constraints

- Decap allows one backend per config, so both logins go through our login
  service on Netlify (`netlify/`).
- GitHub sign-in must behave as it does today, including large photo uploads.
- No database and no new paid service.

## Approaches

1. **Own login service, accounts in Netlify settings (chosen).** One screen for
   both logins. Password resets go through the owner.
2. **Own login service with a user-management screen.** The school manages its
   own users, but it needs a database that we build and maintain.
3. **Hosted service (Decap Turbo, DecapBridge).** Little code, but email-based
   and a third party sits between editors and the repository.

Netlify Identity with Git Gateway was ruled out: Git Gateway is deprecated.

## Design

- Accounts: one Netlify environment variable holding usernames with salted
  password hashes. A script in `tools/` makes the hash, so no plain password is
  stored anywhere.
- Shared GitHub key: a fine-grained token limited to this repository
  (contents read and write), stored only in Netlify.
- After a password sign-in the browser gets a signed session lasting one working
  day, not the GitHub key. The CMS sends its GitHub requests through our service,
  which checks the session and adds the key. GitHub users' requests pass through
  with their own token.
- Password users can publish only page content and the CMS's upload folders, so
  they cannot change the login service or the site's code.
- Each password user's saves record their username as the commit author.
- Removing a user ends their access after the next Netlify redeploy.
- Failed sign-ins are rate limited.

## Left to the builder

- Edge function or serverless function for the request proxy (it must not cap
  photo uploads below what GitHub sign-in allows today).
- Which GitHub API paths the proxy permits for password sessions (only this
  repository).
- Session format, hashing parameters, rate-limit numbers.

## Owner's one-time setup

Create the GitHub token, and enter it and the user list in Netlify.

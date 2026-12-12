# Shared Inner Page Template Implementation Plan

> **For agentic workers:** execute with superpowers:executing-plans, inline. No subagents unless the user asks.

**Goal:** Every inner page built from `page.njk` uses the Our Story design elements.

**Architecture:** Elements Our Story and the other pages both use move into `src/css/design.css`. `page.css` and small markup changes restyle the shared template; class names it already has are kept, so content and CMS blocks are untouched.

**Tech Stack:** Eleventy 3, Nunjucks, plain CSS, `node:test`, Decap preview (`src/admin/preview.js`).

**Spec:** `docs/superpowers/specs/2026-12-12-inner-pages-our-story-design.md` (stage 1 only)

## Global Constraints

- Our Story looks the same after this work as before it.
- No invented text. Pages without `lead` get no large headline.
- No new dependencies. Colours and fonts from `tokens.css`.
- Banner: an editor's Banner photo (`heroImage`), else a first block photo at least 3:1 and 1200 px wide, which then is not repeated below.
- Closing buttons stay, as orange pills.
- Reduced motion switches transitions off.

## Review Focus

- A page with both a Banner photo and a block photo shows both.
- A photo path with no file gives no banner and no broken masthead.
- A long title on a banner stays readable over the photo.
- A long `lead` sentence does not fill the screen in capitals.
- Phone width: no sideways scroll on any page.

---

### Task 1: Shared elements
**Files:** create `src/css/design.css`, `tools/pages.test.mjs`; modify `our-story.css`, `our-story.njk`, `inner-pages.11tydata.js`, `package.json` (`test:pages`).
**Produces:** `.ds-eyebrow`, `.ds-frame`, `.ds-frame__photo`, `.ds-frame__dots`, `.page--banner` (masthead photo from `--banner` on `.page-masthead`).

- [ ] Record computed styles of `/our-story/` at 1440 and 390 px as the baseline.
- [ ] Move the masthead photo, eyebrow and notched-card rules into `design.css`; rename in `our-story.njk`.
- [ ] Compare with the baseline: no differences.

### Task 2: Masthead, opening, page photo
**Files:** modify `eleventy.config.js`, `page.njk`, `page.css`, `inner-pages.11tydata.js` (add `heroImage`, `closing` to `FIELDS`), `admin/config.yml` (rename "Hero photo" to "Banner photo").
**Produces:** `export function pageArt(heroImage, firstPhoto, size) -> { banner: string, photo: object|null }`.

- [ ] Tests: override keeps both; wide photo becomes banner only; narrow or missing file stays a page photo; `primary-school` has `page--banner` and no `page-photo`; `gymnasium` the reverse; `vision-mission` has neither.
- [ ] Implement; run `npm run test:pages`.

### Task 3: Sections and blocks
**Files:** modify `page-blocks.njk`, `page.css`, `page.njk` (closing row).
**Produces:** macro `pill(label, href)`.

- [ ] Tests: `our-campus` sections are numbered 01 to 05; closing links are `.large-button` and never point at the page itself.
- [ ] Implement numbered marked headings, notched section photos, rounded cards, large figures, pill buttons; run tests.

### Task 4: Message pages and CMS preview
**Files:** modify `page.css`, `admin/preview.js`.
- [ ] Round the portrait; mirror the new markup in the preview and register `design.css`, `shapes.css`, `divisions.css`, `closing.css`.

### Task 5: Verify
- [ ] `npm run build`, `npm run test:pages`, `npm run test:oauth`.
- [ ] Browser at 1440 and 390: a banner page, a narrow-photo page, a long sectioned page, a message page, Our Story. No sideways scroll on any of the 49 pages.

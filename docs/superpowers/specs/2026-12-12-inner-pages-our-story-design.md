# Inner pages in the Our Story design

Date: 2026-12-12. Status: waiting for approval.

## Intent

The redesigned Our Story page (commit `ba520bf`) is the reference. The other 49 inner pages should look like they belong to the same site as it.

## Goals

- Every inner page uses Our Story's design elements.
- A few key pages get a hand-made layout.
- After that, every page is checked one by one and finished.

## Not doing

- The homepage, header, footer and menu stay as they are.
- Our Story must look the same after this work as before it.
- No invented facts, figures, quotes or school history. Missing information stays marked as missing.
- Editors must not lose anything they can change in the CMS today.

## Approaches considered

| Approach | Gain | Cost |
|---|---|---|
| A. Restyle the shared template only | One change covers all pages | No page gets more than the common look |
| B. Hand-design every page | Closest to Our Story | 49 layouts, and much new text and photography |
| **C. A, then hand-design key pages** (chosen) | Common look everywhere, more care where it counts | Key pages have their own layout to maintain |

## Stage 1: shared template

Changes go in `page.njk`, `page-blocks.njk`, `page-message.njk` and `page.css`. `src/admin/preview.js` is updated to match.

| Part of a page | New look |
|---|---|
| Title band | Full-width photo cut to the masthead curve, when the page has a wide photo. Otherwise the plain off-white band |
| Opening | Centred uppercase headline with Sky marker, centred intro paragraph, faint grid and shapes |
| Page photo | Rounded card with the notched corner and "+" |
| Headed sections | Number and marked heading; photos in notched cards, alternating sides; white and off-white bands |
| Quick-fact blocks | Large condensed figures, as in Quick Facts |
| Feature and callout blocks | Rounded off-white cards |
| Buttons, including the closing row | Orange pill buttons |

- **Wide photo** means at least 3:1 and 1200 px wide. Eight pages have one today. That photo moves into the title band and is not repeated below.
- A new optional **Banner photo** field in the CMS lets editors set or replace it.
- **Pages with no headline** (33 of 49) get no large headline. I will not write headlines without your approval.
- **Message pages** (Chairman, Principal, Vice Principal) keep their letter layout. Portraits get rounded corners, not the notch.
- **Closing buttons stay.** Our Story dropped them, but on other pages they are the onward links.

## Stage 2: key pages

| Page | Hand-made part |
|---|---|
| Vision and Mission | Photo cards and two columns, as in Our Story's mission |
| Our Campus | A photo card for each space, using the existing classroom, auditorium, pool, gym and ground photos |
| Admission Process | Large numbered steps |

Each gets a short sketch for approval before it is built. They use the text already in `content/pages/*.md`, so CMS editing keeps working.

## Stage 3: page by page

I go through all 49 pages at desktop and phone widths and record each in `docs/page-review.md`:

- layout faults, and titles that cover faces in banner photos
- missing or low-resolution photos
- unfilled "AIIS to confirm" text (12 pages today)
- missing headlines, with a suggested line for you to accept or change
- broken links

Fixes I can make, I make. Anything that needs information or photos from the school is listed for you.

## Constraints

- Eleventy with Decap CMS; no new dependencies.
- Colours and fonts come from `tokens.css`.
- Shared styles move out of `our-story.css` so both use one copy.
- Reduced-motion settings are respected, as now.
- The last section of a page leaves room for the footer banner, which overlaps it.

## Left to the builder

Exact spacing, shape placement, and breakpoints, following Our Story.

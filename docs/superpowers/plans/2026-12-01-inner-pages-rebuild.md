# Inner pages rebuild: match the shadyside-study layouts

Branch: `fix/cms-build-audit`. Owner request (2026-12-01): rebuild the AIIS inner pages so their layout, placement and motion match the local design study. The content stays AIIS's own, edited in Decap CMS.

## Reference (read-only)
Design study: `/Users/amal/Documents/Stellar Edu/1 - Projects/shadyside-study/`, a static replica of another school's site. Serve it with `_tools/serve.sh 8090` from that folder.
- `_docs/COMPONENTS.md`: the component library, the `data-anim` attributes and their HTML.
- `shared/css/site.css`: masthead, notch, sub-nav, breadcrumbs, section-subnav, footer. `shared/css/components.css` and `shared/js/site.js` hold the component and animation code.
- Finished reference pages under `meet-us/`: `our-story/`, `our-story/our-history/`, `our-people/`, `our-people/from-the-president/`, `our-program/`, `our-schools/`. `explore-admission/apply/` is also finished. Each page has its own `page.css`/`page.js`.
- Side-by-side captures of the current AIIS build against the study are in `shadyside-study/_shots/cmp/`: `story-1440-*`, `chairman-1440-*`, `apply-1440-*`.

**Hard rule: no Shady Side material may enter this repo.** That covers their text, names, photos, logos, crest, bulldog, videos, and any finalsite.net / shadysideacademy.org URL. Copy only layout, spacing, type scale, component structure and motion. Where the study shows Shady Side art (crest divider, bulldog), use the AIIS crest (`/assets/logos/crest-web.png`) or a neutral shape instead.

## Mapping the study onto the AIIS brand
- Fonts are the same families as the study (Anton, Fraunces, Geologica), already in `src/css/tokens.css`.
- Colours come from `src/css/tokens.css`:
  - study navy → `--c-navy` / `--c-navy-800`
  - study cream masthead → `--c-bg-alt`
  - study yellow highlight bars and gold rules → `--c-highlight` (Sky)
  - study gold button text / accents → `--c-accent` (Orange)
- The logo, header and footer stay as they are; they are out of scope.

## Where the code lives
- `src/inner-pages.njk` + `src/inner-pages.11tydata.js` paginate `content/pages/*.md`, read by `src/_data/innerPages.js`.
- The layout is `src/_layouts/page.njk`. The `pageSections` filter in `eleventy.config.js` groups blocks into hero / intro / sections.
- Styles are in `src/css/page.css`. JS modules are under `src/js/`, wired via `main.js` / `run-modules.js`. Existing motion helpers: `animate-text.js`, `reveals.js`, `parallax.js`.
- CMS: `src/admin/config.yml` (the `blocks` list widget with `types`, under the `*pageFields` anchor) and `src/admin/preview.js` (editor previews).
- The site menu is in `content/site.json` (`menu[].links[]`), and filters such as `menuSection` live in `eleventy.config.js`.

## Phase A: template, components, CMS (agent A)
1. **Masthead** (study `.page-masthead`):
   - A light band holding a left-aligned page title in the study's title style.
   - On desktop, a sub-nav row above the title listing the sibling pages in the current page's menu section, with the current page marked.
   - The notch, and a hero photo with the notch cut-out when the page has a hero image.
   - With no hero image, the plain masthead with `.page-masthead__notch`.
   - Keep the existing `eyebrow`/menu-section text only if it fits the study pattern.
2. **Breadcrumbs** (study from-the-president): Home › Section › Page, built from `site.menu`.
3. **Mobile "In This Section" dropdown** (study `.section-subnav`, under 600px), built from the same section links.
4. **Intro:**
   - The page `lead` renders as the study's accent heading: Anton, uppercase, with Sky highlight bars that animate in.
   - The first intro paragraph renders in the study's lead-paragraph style.
5. **Sections:** each `## heading` section renders like the study's story/feature blocks:
   - a serif H2, a Sky rule, then the copy;
   - when a section has an image, a split image/text layout that alternates sides;
   - spacing and backgrounds as in the study.
6. **Blocks.** Every existing type keeps rendering, with study styling:
   - `richtext` → prose.
   - `image` → split media.
   - `features` → outline cards grid (study our-schools outline cards / our-story facts tiles).
   - `points` → study list style.
   - New block types, each added to `config.yml` with clear labels and hints:
     - `steps`: numbered accordion, as in study apply `.accordion--numbered`. Items: title, body (markdown).
     - `callout`: outlined callout card, as in study our-story heritage card.
     - `stats`: quick-fact tiles. Items: figure, label.
     - `buttons`: a row of navy buttons. Items: label, link.
     - `divider`: an AIIS-crest divider rule.
7. **Closing links:** the study's navy button row, matching the three buttons at the end of study our-story.
8. **Motion:** match the study's reveals.
   - Title reveal, highlight bars, fade-up on sections, accordion open/close.
   - Reuse the AIIS JS modules where they already do the job; otherwise add a small module.
   - Respect `prefers-reduced-motion`.
   - The AIIS intro overlay (`src/js/intro.js`) stays as is.
9. **CMS preview:** `src/admin/preview.js` renders inner pages with the same markup classes and `page.css`, including the new block types, with animations in their end state.
10. **No content loss:**
    - Before changing anything, save the visible text of every built inner page: `main` innerText from `_site/<slug>/index.html`, in a temp dir outside the repo.
    - After the rebuild, diff it. Every sentence must still appear. Only the decorative/structural text you intentionally added (breadcrumbs, sub-nav labels) may be new.

## Phase B: special pages, migration, verification (agent B)
1. **Message pages** (`chairmans-message`, `principals-message`, `vice-principal-message`) follow the study's from-the-president layout:
   - intro heading, then a split of portrait and opening paragraph;
   - the AIIS crest divider, then the body;
   - the signature styled.
   - Add optional `portrait` and `intro` fields to the page fields in config.yml. Use the existing photos `pages/principals-message.jpg` and `pages/vice-principal-message.png`. Leave the portrait empty where no photo exists.
2. **Steps migration:** convert numbered `features` lists such as `how-to-apply`, `admission-process` and anywhere else headings start with "1.", "2."… into the new `steps` block. The text must stay identical.
3. **Our Story** (`src/_layouts/our-story.njk`, `src/css/our-story.css`, `content/our-story.json`) moves to the study our-story layout:
   - the same masthead/sub-nav/notch/hero as the inner pages;
   - the accent headline with highlight bars;
   - the lead paragraph and outlined callout;
   - quick-fact tiles (study boxed tiles);
   - the mission block;
   - the story blocks;
   - the closing button row.
   It keeps its existing content and CMS fields; add fields only where needed.
4. **Verification** (required):
   - `npx @11ty/eleventy` builds with no errors.
   - Screenshot every inner page at 1440 and 390, with the intro skipped. Set `sessionStorage.setItem('aiis-intro-seen','1')` via `page.addInitScript`; scripts can go in `shadyside-study/_tools/`, where Playwright 1.49.1 is installed.
   - Compare against the matching study page:
     - message pages ↔ from-the-president
     - steps pages ↔ apply
     - Our Story ↔ our-story
     - generic pages ↔ our-program / our-schools / our-history
   - No horizontal overflow at 390, and no console errors.
   - Run the no-content-loss diff.
   - Open the CMS locally: run `npx decap-server` in the repo root and serve `_site`, then open `/admin/`. Confirm that a generic page, a message page, a steps page and Our Story load, and that their previews render.

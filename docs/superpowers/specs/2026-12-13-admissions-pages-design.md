# Admissions pages

Date: 2026-12-13. Status: approved in chat. Admission Process is built first for a look check, then the other four.

## Intent

The five Admissions pages besides Fees should be attractive and easy to use, in the same feel as the new Fees page. Each
leads with what a parent came for.

## Goals and non-goals

- The school's wording stays. No invented facts.
- `[AIIS to confirm: …]` notes are hidden from visitors and stay in the content editor.
- Editors can change everything with the content editor.
- Not building an enquiry form (there is nowhere to send it yet). The homepage, header, footer and Fees page stay as they are.

## Approaches

| Approach | Gain | Cost |
|---|---|---|
| **Shared admissions design, each page arranged by its content** (chosen) | One look, less to maintain | A layout of its own |
| Restyle the standard template | Quickest | Pages still look like every other page |
| Hand-design each page | Most distinct | Five layouts to maintain |

## Design

Revised the same day after the first look was rejected as too plain: the pages must impress.

The school then asked for the old first two sections back, so the opening is the standard one (banner title, heading, text
card beside a photo). Below it, page style `admissions` (`src/_layouts/page-admissions.njk`): one band per heading (the page bar was removed on request), its look chosen by what it holds (steps: a journey of cards ending in the
section's buttons; a `checklist` point list: a
documents tracker with tiles to tick and a progress ring; a photo: split; a point list: notice; anything
else: side-by-side panels).

| Page | Leads with |
|---|---|
| Admission Process | The seven stages as a timeline, then sessions, age rules, documents |
| How to Apply | Five steps, all open; "Register online"; document checklist |
| Admission Enquiry | Call, email and online registration buttons |
| Visit the Campus | Ways to visit as cards, what to expect, address and phone |
| Admissions Events | A card per school stage, then other ways to meet |

## The other four pages (built 13 December 2026)

Same opening and section pieces as Admission Process; what a section holds picks its look (`admissionSections`).

- How to Apply: step cards ending in "Register online", the same documents tracker (ticks are shared between the two pages), two age cards, then buttons.
- Admission Enquiry: four stage cards, then large Call / Email / Register buttons.
- Visit the Campus: icon cards for ways to visit, a numbered route for the day, contact buttons.
- Admissions Events: the site's `photocards` block per school stage (home page photos), icon cards for other events, numbered registration steps.
- `[AIIS to …]` notes stay in the content files but are left out of these five pages (`hideNotes` filter). A line left as a bare label is dropped.
- Admission Enquiry: the opening photo is replaced by a three-step form (block type `enquiry`). The site has no server, so it writes an email to the admissions office for the parent to send.

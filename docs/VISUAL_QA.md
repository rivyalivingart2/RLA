# Visual QA

A page is not finished because it builds. Before a phase is called done, every page changed in it is opened in a real browser and checked.

## Procedure

Screenshots at six widths: 360, 390, 768, 1024, 1440 and 1920 px.

Check each one for: layout and alignment, spacing, typography, image quality, colour contrast (every button's text against its background), horizontal overflow, navigation, forms and their error states, loading and empty states, animation smoothness, reduced-motion behaviour, and browser console errors. Then compare with the references chosen for that page and fix anything that still looks generic, inconsistent or unfinished. Test the main user journeys again.

## Scorecard (target 90 of 100, from recorded checks, never from opinion alone)

| Category | Weight |
|---|---:|
| Visual design and originality | 20 |
| Brand consistency | 15 |
| UX and usability | 15 |
| Typography and layout | 10 |
| Responsive design | 10 |
| Motion and interactions | 10 |
| Accessibility | 10 |
| Performance and code quality | 10 |

## Log

| Date | Page | Widths checked | Result |
|---|---|---|---|
| 31 Dec 2026 | Home | 390, 1440 (still screenshots, local build) | Layout sound. Not yet checked: 360, 768, 1024, 1920, animation in motion, console errors. Known generic patterns to redesign in phase 2: three equal step cards, category pills, repeated radial glows |
| 31 Dec 2026 | Shop list, product, contact | none in the dark theme | Not checked since the brand change |
| 31 Dec 2026 | Home, shop, product, contact, style guide, page not found (English); home (Hindi, Gujarati) | 360, 390, 768, 1024, 1440, 1920 (local build, Chrome) | Phase 1 check, 48 page-and-width combinations. Measured on each: no sideways scrolling, nothing sticking out of the page, every image loaded, one h1, no console errors, the right page language. All passed. Also tested: phone menu opens, traps focus, closes on Escape and returns focus; dialog and side panel the same; skip link is the first Tab stop; choosing Gujarati is remembered and the bare address then opens in Gujarati; with reduced motion every revealed part is visible and nothing animates; the product page shows its text and pictures with JavaScript off. Fixed during the check: the footer glow added empty scrolling below the footer; the phone menu left a 6 px strip of page showing. Looked at as pictures: 390 and 1440 for all pages, 768 and 1920 for two |
| 31 Dec 2026 | Same pages | | Not scored. The 90-of-100 scorecard is for finished page designs. Home, shop and product keep their earlier layouts and the three generic patterns already noted (equal step cards, category pills, repeated glows) until the phase 2 redesign. Not checked: real phones, Safari and Firefox, screen readers, Lighthouse |

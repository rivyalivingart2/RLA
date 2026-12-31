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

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
| 31 Dec 2026 | Phase 2, first part: home (redesigned), shop, a filtered shop, a collection, two products, saved, contact, style guide, page not found; home in Hindi, shop in Gujarati | 360, 390, 768, 1024, 1440, 1920 (local build, Chrome) | 72 page-and-width combinations, all passed: no sideways scrolling, nothing sticking out, no failed image, one h1, no console errors. Also tested: search by name, material and reference; several filters together; sorting; filters kept in the address and after a reload; "Clear all"; the "no design matches" message; quick view; saving a piece, the Saved page and removing from it; picture zoom with arrow keys; the phone filter sheet. Fixed during the check: collection rows overlapped each other; outline buttons used on links had lost their gold border; a second tick box could fail to tick; the sideways row did not line up with the page. Looked at as pictures: home at 390 and 1440, shop at 390 and 1440, product at 1440, quick view, filter sheet |
| 31 Dec 2026 | Same pages | | Home, against the three generic patterns noted before: the three equal step cards are now one numbered line; the category pills are now text links inside each collection; glows are down from four to one. Not scored yet: the 90-of-100 scorecard waits for the hero film and the full motion set. Not checked: real phones, Safari and Firefox, screen readers, Lighthouse |
| 31 Dec 2026 | Phase 2, second part: journal, an article, questions, an answer, a policy, contact; home and shop again; journal in Gujarati | 360, 390, 768, 1024, 1440, 1920 (local build, Chrome) | 54 page-and-width combinations, all passed the same measurements. Also tested: searching the questions, the topic filter, A to Z order, "Show 24 more" on both lists (24, 48, then all 120), opening a question, the draft notice, and the contact page's WhatsApp, phone, email and map links. Not seen: the map itself. This workspace cannot reach Google, so the map area was blank here. It must be looked at after the first deploy |
| 31 Dec 2026 | Same pages | | Not scored. The journal and the questions have no pictures yet, so both are text lists; the 90-of-100 scorecard waits for real pictures and approved text |
| 31 Dec 2026 | Phase 2, third part: Our story, Process, Materials and care, contact (now with address and hours); home, shop and a policy again; Our story in Hindi, Materials and care in Gujarati | 360, 390, 768, 1024, 1440, 1920 (local build, Chrome) | 54 page-and-width combinations, all passed the same measurements. Also checked: the header with six links at 1024 px in all three languages, the phone menu, and the links from each information page to the next. Not seen: the map itself, for the same reason as before |
| 31 Dec 2026 | Contact (visiting hours, reply time, Instagram) and the footer's Instagram link, checked on Contact and Our story | 360, 390, 768, 1024, 1440, 1920 (local build, Chrome) | No sideways scroll and no errors at any width; the links for WhatsApp, phone, email, map and Instagram point to the right places. The map itself still not seen |
| 31 Dec 2026 | Phase 3: a product's order form, the custom order form (also in Hindi), a receipt, a product page with its new buttons; home and Process again | 360, 390, 768, 1024, 1440, 1920 (local build with the throwaway local database, Chrome) | 48 page-and-width combinations, all passed the same measurements. Also done in the browser: an order with two photos from start to receipt; empty and wrong answers refused at each step with the message beside the field, and cleared when corrected; a file that is not a picture refused by the server with every answer kept; a custom order; the seventh order in an hour refused; a receipt after 25 hours showing no personal details; an unknown order ID showing "Page not found"; a review sent and saved as pending. Not done: opening WhatsApp itself (this workspace cannot reach it; the link and its text were read), and anything on Neon or a real host |

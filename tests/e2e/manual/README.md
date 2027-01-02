# Manual browser checks

Python scripts that drive Chrome through the site on the **throwaway local database**. They are part of the checks recorded in `docs/VISUAL_QA.md`; the checks of uploading, films, the focus point and deleting in the library, and those of the writing area, the home page's sections, the announcement, changed addresses and the two-editors warning, those of a creation's uploads, film and large view, and those of moving a card of the order board by mouse and by finger, two people on one order, a hold or a note between the list and the click, and the order card as a PDF, were made with scripts that are not kept here. They are run by hand, not by `npm test`, and they are a stopgap until proper Playwright tests are written in `tests/e2e`.

They never touch Neon. Do not point them at the live site or the live database: they create orders, accounts and reviews.

## Before running

```
pip install playwright            # uses the Chrome already on the computer
npm run db:local                  # terminal 1: the local database, port 4444, empty at each start
export DATABASE_URL=postgres://local:local@localhost:4444/rla NEXT_PUBLIC_SITE_URL=http://localhost:3100
npm run build && npx next start -p 3100     # terminal 2
```

Settings, all optional: `QA_CHROME` (path of Chrome), `QA_OUT` (folder for screenshots, default `/tmp/rla-qa`), `QA_BASE`, `QA_DB`.

## The scripts

| Script | What it does | Needs |
|---|---|---|
| `flow_studio.py` | Creates the owner account, then goes through Studio: orders, notes, assigning, a staff account, reviews, publishing, settings, log out | A freshly started local database |
| `flow_orders.py` | Studio's work with orders: a move on the board, price and approval, starting to make, the order card, an order added by hand, the export opened as a file, and deleting a customer's data, after which nothing of it may be in any table | To run after `flow_studio.py`, whose first order it uses |
| `flow_creations.py` | Creations, testimonials and Instagram posts: their pages, links and sections are not there while they are empty, come at the first visit after publishing, and go after hiding and deleting; nothing of a deleted one is left in the database. With the word `keep` it stops before deleting, so that the two `widths_*.py` scripts find a page of each | To run after `flow_studio.py`, with no creation and no testimonial yet |
| `widths_studio.py` | Every Studio screen at 360, 390, 768, 1024, 1440 and 1920 px: no sideways scroll, labels, one h1, no console errors | To run after `flow_studio.py` (it logs in as that owner), and after `flow_creations.py keep` for the editors of a creation and a testimonial |
| `fresh_after_change.py` | Edits a question and publishes a policy, and checks the public page shows it at the first visit | To run after `flow_studio.py` |
| `widths_public.py` | Public pages at the six widths. Pass page names to check only some | Nothing, or `flow_creations.py keep` for the pages of creations and testimonials |
| `flow_order.py` | An order from the shop to the receipt, wrong answers, a fake picture. The hourly limit is not tried here: that was done with a script that is not kept | A freshly started local database, so that the limit of six orders an hour does not stop it |

To start again with an empty database: stop and restart `npm run db:local`, run `npm run db:setup`, and restart `next start`.

Add a page to `PAGES` in the two `widths_*.py` files when a new page or Studio screen is built.

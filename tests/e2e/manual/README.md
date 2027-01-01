# Manual browser checks

Python scripts that drive Chrome through the site on the **throwaway local database**. They are part of the checks recorded in `docs/VISUAL_QA.md`; the checks of uploading, films, the focus point and deleting in the library, and those of the writing area, the home page's sections, the announcement, changed addresses and the two-editors warning, and those of creations, testimonials and Instagram posts, were made with scripts that are not kept here. They are run by hand, not by `npm test`, and they are a stopgap until proper Playwright tests are written in `tests/e2e`.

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
| `widths_studio.py` | Every Studio screen at 360, 390, 768, 1024, 1440 and 1920 px: no sideways scroll, labels, one h1, no console errors | To run after `flow_studio.py` (it logs in as that owner) |
| `fresh_after_change.py` | Edits a question and publishes a policy, and checks the public page shows it at the first visit | To run after `flow_studio.py` |
| `widths_public.py` | Public pages at the six widths. Pass page names to check only some | Nothing |
| `flow_order.py` | An order from the shop to the receipt, wrong answers, a fake picture, the hourly limit, a review | A freshly started local database, because it uses up the hourly order limit |

To start again with an empty database: stop and restart `npm run db:local`, run `npm run db:setup`, and restart `next start`.

Add a page to `PAGES` in the two `widths_*.py` files when a new page or Studio screen is built.

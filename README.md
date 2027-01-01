# Rivya Living Art website

The public website and the private admin area ("Studio") in one Next.js project. They share the same code, database and hosting; Studio is everything under `/studio`.

Built so far (phase 1, complete): the design system (colours, type, parts, motion), the full database, addresses in three languages, and the first public pages (home, shop, all 120 product pages, contact). `docs/PLAN.md` has the plan and what comes next. Studio (phase 4, first part) has login, orders, reviews, content publishing, settings and staff accounts; product editing (phase 4, batch A), the photo and video library (batch B), and the editors for pages, the journal, questions, the home page and the announcement (batch C) are built too. `docs/PLAN.md`, section 14, lists what is left.

While the site is private, `/en/style-guide` shows every colour, letter size and part working.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the site on your computer |
| `npm run build` | Update the database (if `DATABASE_URL` is set), then build. Netlify and Vercel both run this |
| `npm run lint` | Find code mistakes |
| `npm run typecheck` | Check types |
| `npm test` | Run the unit tests |
| `npm run db:generate` | Create a migration after changing `src/db/schema.ts` |
| `npm run db:setup` | Apply migrations, each one completely or not at all, and load the starting catalogue if the database is empty (part of `npm run build`) |
| `npm run db:local` | Start a throwaway database on this computer for trying orders, reviews and everything in Studio. Run the site beside it with `DATABASE_URL=postgres://local:local@localhost:4444/rla`. Nothing in it is kept |

## Folder map

```
.
├── src/
│   ├── app/                        Pages (the folder path is the web address)
│   │   ├── [locale]/               PUBLIC WEBSITE. [locale] is the language: en, hi or gu
│   │   │   ├── layout.tsx          Outer frame of every public page
│   │   │   └── (site)/             Header, footer and the pages
│   │   │       ├── page.tsx        /en                  Home
│   │   │       ├── shop/           /en/shop             Product list with search and filters
│   │   │       │   ├── collection/ /en/shop/collection/<name>  One of the three collections
│   │   │       │   └── [product]/  /en/shop/<name>      One product
│   │   │       ├── saved/          /en/saved            Pieces saved in this browser
│   │   │       ├── journal/        /en/journal          Articles, and one page per article
│   │   │       ├── faq/            /en/faq              Questions, and one page per question
│   │   │       ├── policies/       /en/policies/<name>  Delivery, returns, privacy, terms
│   │   │       ├── shop/[product]/order/                 Order form for one product
│   │   │       ├── custom-order/   /en/custom-order     Order form for an idea not in the catalogue
│   │   │       ├── order/[orderId]/ /en/order/RLA-…     Receipt: Open WhatsApp, Copy
│   │   │       ├── about/          /en/about            Our story
│   │   │       ├── process/        /en/process          How ordering works, step by step
│   │   │       ├── materials-care/ /en/materials-care   Materials and care
│   │   │       ├── contact/        /en/contact
│   │   │       ├── style-guide/    /en/style-guide      The design system, shown working (private)
│   │   │       ├── [...rest]/      Any other address: "Page not found"
│   │   │       └── not-found.tsx   The "Page not found" page
│   │   ├── studio/                 STUDIO (admin, private, English)
│   │   │   ├── layout.tsx          Outer frame of Studio
│   │   │   ├── login/              /studio/login
│   │   │   ├── setup/              /studio/setup        Makes the first owner account, once
│   │   │   ├── set-password/       One-time links for a new account or a new password
│   │   │   ├── files/              Customers' photos, served only to logged-in staff; files/upload/ takes in
│   │   │   │                       the parts of a picture or video being added to the library
│   │   │   ├── (panel)/            Screens that need a login: dashboard, orders, reviews, settings, staff,
│   │   │   │                       activity, products, media (photos and videos), and pages (Content):
│   │   │   │                       pages/page/, pages/journal/, pages/questions/ and pages/home/
│   │   │   └── (preview)/          A product, page, article, question or the home page before it is published,
│   │   │                           at full width without the Studio menu (login too)
│   │   ├── uploads/                /uploads/<id>/<file>  Pictures and videos added in Studio, for visitors
│   │   ├── globals.css             Global styles and the type classes
│   │   ├── fonts.ts                The four typefaces
│   │   ├── global-not-found.tsx    404 for addresses outside the site and Studio
│   │   └── robots.ts, sitemap.ts   For Google (closed until launch)
│   ├── styles/                     tokens.css (colour, type, shape, space, layers), motion.css, palette.ts
│   ├── components/
│   │   ├── ui/                     Button, fields, dialog, accordion, messages (shared)
│   │   ├── icons/                  The custom Rivya icons
│   │   ├── site/                   Header, footer, announcement bar, language switcher, product card, shop list,
│   │   │                           gallery; home/ has one file for each section of the home page; rich-text.tsx
│   │   │                           draws a written text; picture.tsx draws every picture of the catalogue.
│   │   │                           The `…-view.tsx` files draw a page for visitors and for its preview
│   │   └── studio/                 Sidebar and other Studio parts:
│   │       ├── editor/             What every editor shares: saving drafts, publishing, the two-editors warning, history
│   │       ├── writing/            The writing area for long texts (Tiptap). Nothing outside Studio loads it
│   │       ├── content/, home/     Lists and editors for pages, articles and questions; the home page's sections
│   │       ├── products/, media/   The product editor and lists; the library, the uploader and the picture window
│   │       └── preview-frame.tsx   The bar above every preview
│   ├── features/                   Business logic, one folder per topic
│   │   ├── editing/                Drafts, the two-editors guard and the history, shared by everything that is edited
│   │   ├── products/               Reading the catalogue; search, filters and sorting
│   │   ├── media/                  Photo and video library: upload rules, making the sizes, addresses, serving
│   │   ├── saved/                  Saved pieces, kept in the visitor's browser
│   │   ├── content/                Journal, questions and pages. records.ts drafts, publishes and restores them (and the
│   │   │                           home page's sections); docs.ts has their limits and what stops publishing;
│   │   │                           rich-doc.ts says what a written text may hold
│   │   ├── home/                   The home page's sections (sections.ts), their order, and the new arrivals
│   │   ├── orders/                 Order rules, statuses, WhatsApp message
│   │   ├── reviews/                Product reviews: sending, approving, showing
│   │   ├── staff/                  Studio accounts, login, sessions, password links, activity log
│   │   └── settings/               Contact details and the announcement
│   │                               (in each folder, studio.ts and studio-actions.ts are what Studio does)
│   ├── db/                         schema.ts (all tables), migrate.ts, seed.ts, client.ts
│   ├── i18n/                       config.ts (languages), dictionaries/{en,hi,gu}.json (fixed text)
│   ├── lib/                        Small shared helpers (login session, site settings, contrast);
│   │                               storage/ is the only place that knows where files are kept
│   └── proxy.ts                    Guards /studio and sends "/" to the visitor's language
├── public/
│   ├── brand/                      Logo and icons
│   ├── media/                      The product images that came with the site (same paths the database uses)
│   └── videos/                     Site videos
├── db/
│   ├── migrations/                 Database change history
│   ├── seed/                       Starting catalogue and draft content, loaded by `npm run db:setup`
│   └── legacy/                     Old-site exports (never committed)
├── tests/unit/                     Database, catalogue, languages, design tokens, orders, staff, Studio, media, content
├── tests/e2e/manual/               Hand-run browser checks on the local database (see its README)
├── docs/                           PLAN.md, HOSTING.md, ORDER-FLOW.md, TOOLS.md, DESIGN_REFERENCES.md, VISUAL_QA.md
├── .claude/skills/                 Design and development skills (see SKILLS.md)
└── .env.example                    The settings the site needs
```

## What is edited where

Everything below is done in Studio, without touching the code. Staff save drafts; only the owner publishes, hides, deletes and changes settings. Changes to something that is published are seen by visitors only after the owner publishes them. While the site is private, what was never published shows on it too, marked as a draft.

| What | Where in Studio | Notes |
|---|---|---|
| Our story, Process, Materials and care, and the policies | Content, Pages | A policy also has the date it applies from |
| Journal articles | Content, Journal | A changed address leaves the old one working |
| Questions and answers | Content, Questions | Each needs a source or a linked policy. The owner can delete one for good; its last text can still be read under the list |
| The home page: words, pictures, order, hidden sections | Content, Home page | Order and hiding are saved at once; words and pictures are drafted and published |
| Products, and the text about each collection | Products | Prices, pictures, variants and order-form questions are in the product's editor |
| Pictures, films, their descriptions and captions | Photos and videos | A description belongs to the picture, so it changes everywhere the picture is shown |
| The announcement above the menu, and the contact details | Settings | Saved at once. Owner only |
| Menus, button labels and other fixed words | In the code: `src/i18n/dictionaries/` | The home page's own words start here, until they are changed in Studio |

## Where pictures and videos live

| What | Where it is kept | Who can open it |
|---|---|---|
| The product images that came with the site | Files in `public/media`, part of the repository | Everyone, at `/media/…` |
| Pictures and videos added in Studio (Photos and videos) | This site's own database: the `media` table says what each one is, `stored_files` and `stored_file_chunks` hold the files. A picture is kept as WebP copies at most 640, 960 and 1,600 px wide, without the original; a video as it came (an MP4 without the notes of where it was taken), in parts of 2 MB, with a still picture of it where the browser could take one | Everyone who has the address, at `/uploads/<id>/<file>` |
| Customers' photos, sent with an order or a review | The same `stored_files` table, but with no entry in `media`, so they never appear in the library or at `/uploads` | Only logged-in staff, in Studio |

So an upload made on the live site is never in the repository, and a copy of the repository does not contain it. Backing up the database backs up the files.

## Rules that keep it safe

- Real keys and passwords live only in `.env.local` and in the host's settings, never in git.
- This repository is public. Database exports and customers' photos must never be committed.
- Every Studio page calls `requireStaff()` before it shows anything.

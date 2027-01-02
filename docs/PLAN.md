# Rivya Living Art: final build plan

Final version, 31 December 2026; kept up to date since (last change 2 January 2027). Written so that a new chat can start building from this page alone.
Where this plan differs from the original brief (`RLA build brief`), this plan wins.

## 0. Start here

| Thing | Where it is |
|---|---|
| Code | GitHub `rivyalivingart2/RLA` (public). Work is done on the branch **`phase-1-foundation`**. `main` is what the host builds; it was moved to this version on 2 January 2027 with the owner's permission. |
| Database | Neon project **`rla-website`**. 31 tables (30 since the first deploy on 31 December 2026; the deploy of 2 January 2027 adds one with migration `0007`, and columns with `0008`, `0009` and `0010`): 120 products, and as drafts 120 questions, 120 journal articles and 7 pages. On 2 January 2027, before the deploy, there was one Studio account and there were no orders, reviews, creations or testimonials. Four extra branches hold copies: `backup-before-first-deploy` and `backup-before-second-deploy` (the database as it was before each change, untouched), `rehearsal-first-deploy` and `rehearsal-second-deploy` (where the changes were tried first). The owner can delete them once the site has been checked. |
| Hosting | Netlify project **`rla2`** (`rla2.netlify.app`), locked behind the Netlify team login. It builds `main` only. Its variables are set. Last deploy: 2 January 2027, commit `9c2c81b` (phases 1 to 3 and phase 4 up to batch E), asked for by the owner. Its build applied the four migrations to the live database; the products, articles, pages and questions were compared before and after and are identical. The deploy before it was `493f11d` (31 December 2026). |
| Project rules for AI tools | `AGENTS.md` in the repo (short; current rules only) |
| Brand guide | `docs/brand/brand-guidelines-dark.md` and `docs/brand/brand-board-dark.png` |
| Design references | `docs/DESIGN_REFERENCES.md` (shortlist, rules, matrix) and the owner's full library in `docs/design-references/` |
| Visual checks | `docs/VISUAL_QA.md` (procedure, scorecard, log) |
| Other docs | `docs/HOSTING.md`, `docs/ORDER-FLOW.md`, `docs/TOOLS.md`, `README.md`, `SKILLS.md` |

Built so far (phase 1 complete, phase 2 begun; see section 14): project structure; the full token system (colour, status colours, type hierarchy, shape, space, elevation, layers, breakpoints, container widths) and four fonts; the shared interface parts in `src/components/ui`; the custom icons; the full database schema with migrations that keep the 120 products; addresses in three languages (`/en`, `/hi`, `/gu`) with a remembered language switcher and a phone menu; the home page, shop list, 120 product pages and contact page (older styling, since redesigned, see below); a private style-guide page at `/en/style-guide`; a locked Studio shell; the WhatsApp message builder; database setup that runs with every build.

Phase 2 so far: the home page redesigned (full-screen hero, the three collections, one piece from each category, how ordering works, custom order call); the shop with search, filters (collection, category, size), sorting, quick view and a page for each collection; the product page with picture zoom, "What we settle with you", similar pieces and a save button; saved pieces at `/saved`, kept in the visitor's browser; the round Ask on WhatsApp button on every page; the journal and the questions (each a searchable list, 24 at a time, plus a page per item); the four policy pages; the contact page with phone, email, WhatsApp, Instagram, address, visiting hours, reply time and a map; Our story, Process and Materials and care.

Phase 3: the order form for every product and the custom order form (three steps, up to 3 reference photos), the receipt with Open WhatsApp and Copy, product reviews saved as pending, and the hourly limits. 45 passing tests. Orders and reviews have been tried only on a throwaway local database (`npm run db:local`), never on Neon or a host.

Phase 4, first part (deployed to the private site on 31 December 2026 with the owner's permission): Studio login with owner and staff accounts; the first owner account made once at `/studio/setup`; the dashboard; the order list with search and status filter; the order page (customer, what they sent, reference photos, status with history, staff notes with follow-up dates, assigning); review approval; publishing, hiding and returning to draft for pages, questions and articles, one at a time or a whole list; editing a question's wording; the contact details in Settings; staff accounts through one-time links; the activity log. 54 passing tests. Before the deploy it was tried only on the throwaway local database, so the owner's first login on the private site is the first real one. Still to build in phase 4: see section 14.

Phase 4, batch A, products (1 January 2027): the product list with search, filters, sorting, column choice and bulk hide or show; the product editor (texts in three languages, size, material, price, delivery days, featured, order, variants, pictures with drag-to-reorder and required descriptions, order-form questions); draft, full-width preview, publish; edit history; the two-editors warning; collections and categories. On the public side: variants with their prices on the product page, the order form, the receipt and the WhatsApp text; old addresses lead to the new one; "Featured" decides which pieces the home page shows. No database change. 118 passing tests. Tried in Chrome on the throwaway local database only.

Phase 4, batch B, photos and videos (1 January 2027): the library at `/studio/media` with search and filters; several files added at once, sent in parts, going on after a lost connection; a page for each item with its description in three languages, the point that must stay in view with the four crops, where it is used, and deleting; uploading from inside the product editor. On the public side every picture goes through `src/components/site/picture.tsx`, which serves ready copies of uploads and follows the chosen point. One database change, `0007_files_in_parts`, which adds and moves nothing. 190 passing tests. Tried in Chrome on the throwaway local database only.

Phase 4, batch C, the editor (1 January 2027): a writing area (Tiptap) for the three information pages, the policies and the journal, with headings, lists, quotations, links and pictures from the library, in three languages; new articles; adding, editing and deleting questions; the sections of the home page (words, pictures, order, hiding), with two new ones, New arrivals and From the journal; the announcement bar. Draft, preview, publish, history and the two-editors warning work the same everywhere. On the public side: an article shows its cover, an empty journal or question list leaves the menu, and pages are read from the database once a day or when something changes. One database change, `0008_questions_with_drafts`. 306 passing tests. Tried in Chrome on the throwaway local database only.

Phase 4, batch D, creations, testimonials and Instagram posts (2 January 2027): their Studio screens, with drafts, history, a place for the customer's permission, an order that is changed by dragging, and deleting for good; the public gallery `/creations` with a page for each piece, the page `/testimonials`, and three sections of the home page. All of it is empty, so visitors see none of it: the pages answer "Page not found", and no menu, home page or sitemap names them until the first entry is published. Pictures of the shop and of the gallery open over the whole screen, and a film can be part of a creation. One database change, `0009_creations_and_testimonials_with_drafts`. 391 passing tests. Tried in Chrome on the throwaway local database only.

Phase 4, batch E, orders (2 January 2027): orders as a list or as a board, whose cards are moved by dragging, with the keyboard or from a menu; the price agreed for the whole order; the customer's approvals (design, size, spelling, colours, price, start date), each with its day and its way; orders that came by WhatsApp, by phone or in person, added by the owner; an order card for A4 and A5 paper; the export for Excel or Google Sheets (5,000 orders at most, always logged); and Customers' data, where the owner deletes what is no longer kept, never of an open order or one on hold. One database change, `0010_orders_by_hand_and_agreed_price`. 477 passing tests. Tried in Chrome on the throwaway local database only.

The journal (120 articles), the questions (120), the policies and the three information pages are **drafts** brought over from the previous website's repository (its files, not its database). They are visible, marked as drafts, only while the site is private, and need the owner's approval. Their text lives in the database, where Studio edits and publishes them.

Deployed to the private Netlify site twice on 31 December 2026 (`08ab960`, then `493f11d`), and a third time on 2 January 2027 (`9c2c81b`, phase 4, batches A to E), each time with the owner's permission. `main` moves only when the owner says "deploy", and each deploy needs a new yes. The deployed pages can be looked at only by the owner (they are behind the Netlify login), including the contact map and a first test order.

**Asked for by the owner on 2 January 2027, after the deploy:** a live view of every page with editing inside Studio (batch W below), then batches F, G and H. **Phases 5 and 6 stay paused** until the owner says so. Nothing of this is deployed without a new yes.

First steps in a new chat: attach the repo, check out `phase-1-foundation`, read `AGENTS.md` and this plan, run `npm install`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then continue with the first open batch of section 14. Phases 5 and 6 are paused. To try anything in a browser, use the throwaway local database and the scripts in `tests/e2e/manual`; never the live database.

## 1. Standing rules from the owner

1. **No deploy without permission.** Nothing goes to Netlify, Vercel or any host until the owner says so. Hosts rebuild when `main` changes, so `main` is never touched and no pull request is opened without that permission. Work is saved on other branches.
2. **Free to change host.** The site must run unchanged on Netlify and on Vercel (`docs/HOSTING.md`). No host-only code outside `src/lib/storage`.
3. **Free tools only.** Ask before anything that costs money or deletes data. Note: Vercel's free plan does not allow commercial sites, so a live shop there needs its paid plan.
4. **Separate from RivyaLivingArt2.0.** Own database and own file storage. Never connect to the old database or its Vercel Blob store.
5. **Private until launch.** The host login lock stays on until the owner says all work is complete. Search engines are blocked until `SITE_INDEXABLE=true`.
6. **Honesty.** No invented reviews, customers, ratings, testimonials or business claims. No placeholder text. Sections with no real content stay hidden.
7. **Brand.** Rivya Living Art (RLA is only the short form). Dark Botanical Luxury guide; black and dark green lead.
8. **Design rules.** Sections blend into their neighbours; little blank space, with gradient or image backgrounds where they suit; current animation techniques; Lucide plus custom Rivya icons.
9. **Prices.** "Price on request", arranged on WhatsApp, unless a product has a price set.
10. **Releases.** Work on a branch; release in batches only after the owner approves; lint, type-check, tests and build must pass first; a code change never deletes existing data, addresses, prices or images.
11. **Never put test orders in the live database.** Use a Neon branch or a local test database.
12. **One AI tool changes the code at a time.**
13. **Secrets** (passwords, connection strings, keys) never go in code, chat or GitHub.

Out of scope: online payments, customer accounts, PDF quotations, newsletter, copying products or prices from other websites.

## 2. Stack

Next.js 16.5+ (App Router, Server Components, Server Actions, Cache Components), React 19.3+, TypeScript 6.0 (newest that Next.js supports), Node 22, Tailwind CSS 4.3+ with token files, Radix UI in the shadcn/ui style, Lucide, clsx, tailwind-merge, class-variance-authority, tw-animate-css, Neon Postgres with Drizzle ORM, Zod on every form and server action, Sharp for image resizing, GSAP 3.15+ with ScrollTrigger (public site only, loaded only where used; CSS for simple motion; no second animation library unless GSAP cannot do the job), Tiptap 3 (Studio editor), TanStack Table (Studio data tables), Playwright (browser tests and visual checks), read-excel-file and fflate (Excel import), argon2id password hashes. Always install the latest stable version and check that Next.js supports it.

## 3. Folder structure

```
src/
├── app/
│   ├── [locale]/layout.tsx      Outer frame of the public site (sets the page language)
│   ├── [locale]/(site)/         Public pages under /en, /hi, /gu, and their not-found page
│   ├── studio/                  Admin area, with its own outer frame
│   ├── uploads/                 Library pictures and films, at /uploads/<id>/<file>
│   ├── api/                     Only where a page cannot do the job (private file download)
│   └── global-not-found.tsx, robots.ts, sitemap.ts, opengraph-image.tsx
├── styles/                      tokens.css, motion.css, palette.ts
├── components/                  ui/  site/  motion/  icons/  studio/
├── features/                    products/ orders/ reviews/ creations/ testimonials/
│                                instagram/ media/ staff/ settings/ import/
│                                content/ (pages, articles, questions)  home/ (home page sections)
│                                editing/ (draft, history and two-editors rules shared by all)
├── db/                          schema.ts, client.ts, migrate.ts, seed.ts
├── i18n/                        config.ts, dictionaries/{en,hi,gu}.json
├── lib/                         auth/, storage/, utils
└── proxy.ts                     Guards /studio and picks the language (Next.js 16 name for middleware)
public/ brand/ media/ videos/    db/ migrations/ seed/    scripts/    tests/ unit/ e2e/    docs/
```

Pages stay thin; business logic lives in `src/features/<topic>/`.

The public site and Studio each have their own outer layout, so there is no `src/app/layout.tsx`. A public page reads its language with `getText()` (`src/i18n/server.ts`), which uses Next.js root parameters; nothing is passed down by hand.

## 4. Database (Neon `rla-website`)

Visitor-facing text is stored per language as `{ en, hi, gu }`. Editable records (products, pages, posts) have draft and published versions.

| Table | Holds |
|---|---|
| `collections` | The three collections: Furniture and spatial art, Memory art, Personal art and gifts |
| `categories` | Shop categories inside a collection |
| `products` | Product text (3 languages), dimensions, material, base price (may be empty), delivery days, status (draft / published / hidden), featured, sort order |
| `product_variants` | Sizes and options with their prices |
| `product_images` | Ordered product photos |
| `product_fields` | The customization questions for a product's order form |
| `media` | Every image and video: where stored, alt text (required), size, type |
| `stored_files`, `stored_file_chunks` | The files themselves (customers' photos, Studio uploads), so they do not depend on the host. A large file is kept in parts of 2 MB. A customer's photo has no entry in `media`, so it never appears in the library or at a public address |
| `orders` | Order ID, status, product and variant (name and price copied in), answers (in question order), notes, quantity, date needed, name, phone, email, address, consent time, language. The price of one piece as the website showed it, and the price agreed for the whole order; where the order came from and, for one added by hand, how it came and how the customer agreed; a hold with its reason |
| `order_photos` | Up to 3 private reference photos per order |
| `order_notes` | Staff notes and follow-up dates. The customer's original brief is never edited; changes are added as notes |
| `order_events` | History: status, assignment, approvals, agreed price, hold, completed address, deleted photos. Cancelling, taking up again, moving back, and starting without every approval need a written reason |
| `reviews` | Product reviews: rating, text, optional photo, status (pending / approved / hidden), source |
| `testimonials` | Testimonials with source, permission and approval date |
| `creations`, `creation_images` | Newly finished pieces with real photos. Like testimonials they have drafts, and each needs a source, a permission and an approval date |
| `blog_posts` | Journal articles with topics, cover, status |
| `faqs` | Questions and answers, each with its own page. They have drafts like the other records |
| `instagram_posts` | Links of posts and reels to embed |
| `pages` | Our story, Process, Materials and care, and the policy pages, with an effective date |
| `home_sections` | What was changed in the sections of the home page: words, pictures, place, hidden or not. A section without a row shows the website's own words |
| `redirects` | Old addresses and where they lead |
| `revisions` | Edit history of products, pages, posts, questions and home sections (latest 20 shown), and the last text of a deleted question. Nothing is kept of a deleted creation or testimonial |
| `activity_log` | Who changed what, and when |
| `staff`, `staff_sessions`, `login_attempts`, `staff_requests` | Studio users, logins, rate limiting, account and password-reset requests |
| `rate_limits` | Order and review attempts per visitor |
| `site_settings` | WhatsApp number, phone, email, address, visiting hours, usual reply time, map link and map place, social links, announcement bar |

The six existing tables are changed by migrations; the 120 products are kept. `npm run build` applies migrations on any host.

State on 2 January 2027: all tables above are defined in `src/db/schema.ts`. Six migrations were applied to the live database by the first deploy. They were first tried on a Neon copy, whose result matched, table for table and product for product, what the tests expect:

- `0001_full_schema` creates the new tables and moves each product's category, pictures and order-form questions into `categories`, `media`, `product_images` and `product_fields`. It deletes nothing.
- `0002_drop_moved_product_columns` first checks that every category, picture and question arrived, and only then removes the old columns.
- `0003_contact_map_place` adds one column to `site_settings` for the place the contact page's map is drawn for.
- `0004_contact_address_hours` adds the address and the opening hours to `site_settings`.
- `0005_contact_reply_time` adds the usual reply time to `site_settings`.
- `0006_order_answers_in_order` keeps an order's answers as a list, in the order the questions were asked.

Four more belong to the deploy of 2 January 2027. On that day all four were first tried on a Neon copy of the live database (`rehearsal-second-deploy`): every row of the 13 tables compared stayed as it was, and the finished structure is the same as the one the tests use. The whole build was also run on a local database that the older version had set up, and no row of its 30 tables changed:

- `0007_files_in_parts` adds the table `stored_file_chunks` and the column `stored_files.chunks`. It changes no row.
- `0008_questions_with_drafts` adds the columns `draft`, `version` and `published_at` to `faqs`. A question that is public already takes its last change as its publishing date. Nothing else is changed.
- `0009_creations_and_testimonials_with_drafts` adds the same three columns to `creations` and `testimonials`, in the same way. Both tables are empty in the live database.
- `0010_orders_by_hand_and_agreed_price` adds `agreed_price_inr`, `channel` and `consent_note` to `orders` and `details` to `order_events`, all empty, and two checks. It changes no row.

After the migrations, the same build step loads the draft journal, questions, policy pages and contact details from `db/seed/content`, only where the database has nothing (see `db/seed/README.md`). What the owner took away in Studio does not come back at a later build: a contact detail that was emptied, or questions that were all deleted.

Each migration runs as one transaction (`src/db/migrate.ts`): it finishes completely or leaves the database exactly as it was. The tests run both migrations on a copy of the data in its old shape and compare the result, product by product, with the seed file. The live data was compared with the seed file on this date (read only) and is identical, so the test covers what the live database holds.

Details worth knowing: the three collections come from the old site's "tier" of each product (large, memory, personal). Products keep their reference (DP001 ...) as their ID. `orders.customization` is the customer's own notes. Draft edits wait in a `draft` column and `version` counts saves, for "draft, preview, publish" and the two-editors warning.

## 5. Pages

Public, each under `/en`, `/hi`, `/gu` (`/` goes to the saved language):

| Address | Page |
|---|---|
| `/` | Home, in this order until the owner changes it: hero film or image, new creations, collections, new arrivals, one piece of each category, how ordering works, custom order call, testimonials, Instagram, latest journal articles. The hero always stays first. A section with nothing real to show is left out |
| `/shop`, `/shop/collection/[slug]` | Products with search (name, reference, material), filters (collection, category, size), sort; quick view |
| `/shop/[product]` | Gallery with zoom, price or "Price on request", variants, customization, delivery time, reviews, similar pieces, Ask on WhatsApp |
| `/shop/[product]/order` | Three-step order form that adapts to the product |
| `/custom-order` | The same form for an idea not in the catalogue |
| `/order/[orderId]` | Receipt: order ID, WhatsApp button, copy-the-brief button |
| `/saved` | Saved pieces, kept in the visitor's own browser, no account |
| `/creations`, `/creations/[slug]` | New creations: a gallery whose pictures open over the whole screen, and a page for each piece. "Page not found" until the first one is published |
| `/journal`, `/journal/[slug]` | Blog with topics, search and sorting |
| `/testimonials` | All testimonials; linked in the phone menu, the footer and the home page. "Page not found" until the first one is published |
| `/faq`, `/faq/[slug]` | Searchable questions |
| `/about`, `/process`, `/materials-care`, `/contact` | Information pages; contact has phone, email, map link |
| `/policies/[slug]` | Privacy, Terms, Delivery, Returns; Accessibility is written in phase 6, after the accessibility check it has to describe |

Every page also has a floating Ask on WhatsApp button, a language switcher that remembers the choice, and a "Pause effects" control in the footer. Above the menu there can be one announcement line, switched on in Settings.

Built today: `/`, `/shop`, `/shop/collection/[slug]`, `/shop/[product]`, `/saved`, `/journal`, `/journal/[slug]`, `/faq`, `/faq/[slug]`, `/policies/[slug]`, `/about`, `/process`, `/materials-care`, `/contact`, `/shop/[product]/order`, `/custom-order`, `/order/[orderId]`, `/creations`, `/creations/[slug]`, `/testimonials`, plus `/style-guide` (private; it returns "Page not found" once `SITE_INDEXABLE=true`). The language switcher is in the header, the phone menu and the footer. A page that is not built yet does not exist and is not linked; there are no stand-in pages on the public site. A product's main button opens its order form; a smaller link still opens a WhatsApp chat about the piece.

Studio (English, private): login; dashboard (needs attention, new orders, due soon, follow-ups due, recent activity); orders (list and board, notes, assignment, printable order card, CSV export); products (edit, variants, images with drag-to-reorder, order-form questions, translations, draft / preview / publish); Excel import with preview and error report; collections and categories; reviews; creations; journal; testimonials; FAQs; Instagram; pages and home sections (Tiptap); media library; language review; redirects; SEO check; activity log; staff; settings. Ctrl K finds any Studio screen.

## 6. Ordering rules

| Item | Rule |
|---|---|
| Name | Required, 2 to 100 characters |
| Phone | Required, 10 to 15 digits; a 10-digit number gets +91 |
| Email | Optional, up to 180 characters |
| Address | Required: line, city, state, 6-digit PIN |
| Notes | Up to 1,200 characters; short answers up to 240 unless the question sets its own limit |
| Quantity | Whole number, 1 to 500 |
| Date needed | Optional, not in the past |
| Consent | Must be ticked before saving |
| Product | Only a published product can be ordered |
| Attempts | At most 6 per visitor per hour |
| Photos | Up to 3, each 3 MB or less, JPG, PNG or WebP only; resized to 1,800 px at most and stored privately; total storage capped at 300 MB, shared with the library, whose uploads stop at 250 MB so that customers always have room |

Process: (1) validate on the server and save the order and photos, (2) create the order ID, (3) show the receipt with a WhatsApp message to the shop's number holding the order ID, product, customization, address, date needed, price or "to be confirmed", and a Studio link. Photo addresses never go in the message. The customer presses Send; the site never sends it. Submitting the form does not confirm an order or take payment. Design, size, spelling, colours, price and start date need the customer's recorded approval before work begins.

Order statuses: new, confirmed, making, shipped, delivered, cancelled.

Reviews: a visitor's review is saved as pending and shown only after staff approve it. Star ratings reach Google only from real, approved reviews.

## 7. Policies to publish (the owner's existing terms)

| Topic | Rule |
|---|---|
| Delivery | Surat, and other Indian addresses after a courier check; no international delivery. Installation in Surat only, by arrangement. Charges quoted in INR before the customer accepts |
| Cancel before work starts | Full refund |
| Cancel after work starts | Reviewed individually; no automatic loss of deposit |
| Custom pieces made correctly | No change-of-mind returns |
| Damaged or wrong pieces | A suitable remedy, including a refund. Report preferably within 7 days, with photos. Approved refunds start within 7 business days |
| Privacy: inquiry that did not become an order | Deleted 90 days after last contact |
| Privacy: completed or cancelled order | Deleted 12 months after closing |
| Privacy: customer photos | Deleted 90 days after closing. Photos are sent only with an order, so there are none from unsent forms |
| Privacy requests | Acknowledged within 2 business days, 30-day target |

Deletion is run by the owner from Studio, not automatically; an open order or a recorded hold stops it. The privacy page names the services actually used (the host, Neon, Instagram embeds) and says that a customer's words, name and photographs are shown only with permission and taken away when it is withdrawn. Each policy shows its effective date.

## 8. Content and image rules

- Design images are labelled "Design visualization". Real photos of finished work go in Creations. The owner may also add one to a product; it is then marked "Photo of a real finished piece", on its card and on the product's page, and never captioned as a visualization.
- A testimonial or creation story needs its source, permission and approval date before publishing. Only a real testimonial shows a rating or customer photo. A new FAQ answer needs a source or a linked policy.
- Limits: title 120 characters, description 300, menu label 60, at most 12 links in a menu and 20 sections on a page. Addresses use small letters, numbers and hyphens.
- A long text may have 300 parts, 60,000 characters and 20 large headings in each language, lists up to 3 levels deep, and captions of 300 characters. Links lead to https, http, mail, telephone or a page of this site, never into Studio. An article has 1 to 5 topics. The announcement has up to 140 characters.
- A creation has a title of up to 120 characters, a story of up to 1,200 and 1 to 24 photographs and films, the first a photograph or a film with a still. A testimonial has a quote of 10 to 600 characters, a name of up to 80 and a detail (city, occasion) of up to 80. A note of the permission has up to 300.
- A picture's caption comes from the library and shows under the picture in a text; the writer may give it another one for that place. In a creation the library's caption stands under each picture and in the large view.
- Uploads: images JPG, PNG or WebP up to 20 MB and at least 320 px a side, saved as WebP at 640, 960 and 1,600 px, never larger than it was, without the original and without the place where it was taken; video MP4 or WebM up to 40 MB, kept as it came, except that the notes a phone leaves in an MP4 (such as the place) are emptied. File type and size are checked on the server, by the file's contents. Every image needs alt text.
- Films from the library never play by themselves on a public page: a still with a play button, loaded only when pressed. The film on the home page is a file in `public/videos`, never an upload. Reason and numbers: `docs/HOSTING.md`, "Traffic".

## 9. Design

Tokens are in `src/styles/tokens.css` and `src/styles/motion.css`; never hard-code a colour or font. `/en/style-guide` shows every token and part in use, with the contrast of each text and background pairing; a test fails if a pairing drops below WCAG AA.

| Colour | Value | Use |
|---|---|---|
| Obsidian Black | `#050908` | Page background |
| Deep Forest Green | `#071C17` | Hero, footer, gradient starts |
| Royal Emerald | `#123D32` | Glows and feature areas |
| Surface | `#10251F` | Cards, form fields |
| Midnight Navy / Deep Ocean | `#080F24` / `#142B49` | Inside gradients only |
| Champagne Gold / light | `#C9A879` / `#E8D3A8` | Accents, primary buttons, labels |
| Antique Gold | `#987445` | Borders only |
| Pearl Ivory | `#F5F0E6` | Main text |
| Muted Sage | `#A4B5AC` | Secondary text |

Fonts: Bodoni Moda (headings), Cormorant Garamond italic (golden accent words), Manrope (everything else), Geist (Studio). Hindi and Gujarati need matching Noto fonts in phase 5.
Type scale (phone to desktop): display 44 to 120 px, h1 36 to 72, h2 32 to 60, h3 20 to 26, body 15 to 17, label 11 px capitals.
Shape: buttons 6 px radius, cards 12, images 8, faint gold borders, 48 px touch targets.
Wording: slogan "Preserving Moments. Creating Art."; hero "Memories, Made Eternal."; creations "Personal stories. Artful forms."
Logo: the owner's logo with its green ink changed to ivory (`public/brand/*-on-dark.png`), a stand-in until an official light version arrives.

Design process (from the owner's CRAFT reference system; details in `docs/DESIGN_REFERENCES.md`):

1. **Research before designing.** For each page type, study at least three real examples chosen for that page and record them in the reference matrix. References are for learning only; nothing is copied, and a site that could not be opened is never claimed as inspected.
2. **Avoid generic AI design.** No purple-to-blue gradients, heavy glass effects, random glowing orbs, repeated bento or three-column feature grids, identical rounded cards in every section, needless pill badges, generic centred heroes, decorative icons with no purpose, default component styling, identical spacing everywhere, generic marketing copy, fake statistics. Cards are used only where they help. Pages do not all share one structure.
3. **Layouts with intent.** Asymmetric and editorial grids, full-bleed photography, split-screen and typography-led sections, controlled overlaps, varied section compositions, clear hierarchy.
4. **Complete token system.** Besides colour and type: status colours (success, warning, error, info), elevation, z-index, breakpoints and container widths, all in `src/styles/tokens.css`.
5. **Full type hierarchy.** Hero, page and section headings, subheading, body, navigation, labels, buttons, captions, and for Studio: metrics and data tables.
6. **Visual QA before "done".** Screenshots at 360, 390, 768, 1024, 1440 and 1920 px, the checklist and the 90-of-100 scorecard in `docs/VISUAL_QA.md`.

The home page was redesigned on 31 December 2026 after the reference research: the three patterns of point 2 it had (equal step cards, category pills, repeated glows) are gone. Home sections that need content which does not exist yet stay hidden until it does: New arrivals, From the journal, new creations, testimonials and Instagram are built and appear by themselves; the making film waits for the owner.

Layout and accessibility: mobile first; form fields use 16 px text so iPhones do not zoom; visible keyboard focus and a skip-to-content link; WCAG 2.1 AA contrast; every button's text is checked against its background.

## 10. Motion

| Effect | Behaviour |
|---|---|
| Hero heading | Masked upward reveal, 1.2 to 1.5 s, 40 ms letter stagger; buttons follow |
| Hero background | Silent looping film with play and pause, or a slow emerald and navy drift |
| Resin pour story | Scroll-pinned sequence through pour, gild, cure, polish (canvas image sequence) |
| Section arrival | Blur-to-clear rise as a section enters (CSS scroll-driven, already built) |
| Images | Clip-path reveal, 3% parallax, hover zoom 102 to 105% |
| Product cards | Lift, pass of light, thin gold edge that follows the cursor |
| Gold words | Slow metallic shimmer, 6 to 8 s |
| Buttons | Gold fill and magnetic pull, 0.3 s; shrink to 98% when pressed |
| Menu links | Gold underline grows from the left, 0.2 s |
| Cursor | Soft green and gold light that follows the mouse; dims over images and form fields |
| Page transitions | Soft fade with a small vertical move, 0.5 s |

Durations by purpose: micro-interactions 120 to 250 ms, component transitions 200 to 400 ms, section reveals 400 to 800 ms, hero sequences 800 to 1,500 ms. No scroll hijacking, no layout shift, animations are cleaned up when a page is left, and 3D (Three.js) is used only if it clearly improves a page.
Rules: text is readable even if no animation loads; animation starts only after the page has appeared; "Pause effects" turns everything off; effects stop when the tab is hidden; reduced-motion visitors get a still page; heavy effects (cursor light, pinned sequences, parallax) are off on phones, slow connections and data-saver mode. One easing: `cubic-bezier(0.16, 1, 0.3, 1)`. Target 60 fps on a mid-range Android phone.
Studio stays calm: colour changes on hover, a gold line on the selected item, a frosted login card, draggable order cards, no moving backgrounds.
Studio design puts speed of work before decoration: collapsible sidebar, breadcrumbs, command palette (Ctrl K), page actions in one place, data tables with sorting, filters, column choice, bulk actions and pagination, date-range controls, loading skeletons, useful empty states, clear error recovery, full keyboard use. No large number cards or charts unless they show something staff act on.

## 11. Studio and security

| Task | Owner | Staff |
|---|---|---|
| Save drafts | Yes | Yes |
| Publish or hide | Yes | No |
| See orders | All | Only those assigned |
| Add notes and follow-up dates | Yes | On assigned orders |
| Add to the photo and video library | Yes | Yes |
| Change the details of a library item that is on the website, say whether it is a visualization, delete an upload | Yes | No |
| Put creations and testimonials in order, delete them for good; manage the Instagram posts | Yes | No |
| Assign orders, add manual orders | Yes | No |
| Export orders, delete customer data | Yes | No |
| Manage staff, settings, menus | Yes | No |

- Passwords: 16 to 200 characters, stored as argon2id hashes. Sessions: httpOnly secure cookies, signed out after 30 minutes idle or 8 hours. Login: 10 tries per login per 15 minutes. Password links work once and expire in 30 minutes. New accounts start as staff. Changing someone's access signs them out everywhere.
- Every private request is checked on the server with `requireStaff()`, in the proxy and again in every page and server action. Requests from other sites are refused. Studio pages cannot be framed and are never cached publicly. Exports are capped at 5,000 rows and logged. Parameterized SQL only.
- The first owner account is made at `/studio/setup`. That page works only while the site is private and no account exists; afterwards it sends everyone to the login page. Staff accounts are made by the owner on the Staff screen: Studio shows a one-time link, and the owner sends it to the person. There is no email sending and no public "request an account" form.
- If the only owner forgets the password, nobody in Studio can make a new link. Recovery is done in the database by whoever maintains the site (delete that owner's sessions and set a new password link by hand). A second owner account avoids this.
- Choices made while building, open to change: assigned staff may change an order's status; a reason is required to cancel an order, to take it up again, to move it back, and to move it into or past Making while the customer has not approved everything; other moves forward need none; review photos are shown to the owner only; reviews are approved by the owner only.
- An action on a screen that may hold unsaved work calls `requireStaff({ stay: true })` or `requireOwner({ stay: true })`. When the login has ended it does nothing and answers with the sentence `loginEnded`, and the page keeps what was typed. Without `stay` the person is sent to the login page. `src/proxy.ts` lets Studio server actions, the address that receives the parts of an upload (`/studio/files/upload`) and the one that hands out the order list (`/studio/files/orders-export`) through without a cookie for this reason; each of them makes the real check itself.
- Choices made while building the product screens (batch A), open to change:
  - Staff make and edit drafts. Only the owner publishes, hides, shows again, and changes collections and categories.
  - A draft holds the whole product, including the order of its pictures. A picture's description belongs to the picture in the library, so publishing a changed description changes it wherever that picture is used.
  - The second person's save is refused with the name and the time. They can open the other version or press "Save mine anyway". Publishing never overwrites someone else's save.
  - Products, collections and categories are never deleted in Studio, only hidden. Hiding a category or a collection hides its products. New categories can be added, new collections cannot. A category's address never changes.
  - A product's changed address leaves a redirect behind, in every language, also for its order form. It is a temporary one, like an article's (see batch C).
  - The history keeps every published version and shows the latest 20. Bringing one back makes it the draft; nothing is published by that.
  - The public order of collections and categories follows their order in Studio. It is exactly the old order until the owner first changes it.
  - Price line: a product's own price if it has one; else "From" and the lowest price of its variants (also when only one has a price); else "Price on request".
  - "Featured" puts a piece first when the home page picks the piece for its category or the picture for its collection.
  - The preview opens at full width without the Studio menu, at the same address. It does not draw the site's header and footer, and says so.
  - Every saved draft writes a line in the activity log. If that line cannot be written, the save still counts.
  - The editor is one column with a list of its parts beside it, so wide screens have empty space on the right.
- Choices made while building the photo and video library (batch B), open to change:
  - Staff change an item's description, caption and point to keep in view only while visitors do not see it (unused, or used in a saved draft only). Once it is on the website only the owner does, because the change shows at once.
  - The two-editors warning works here too. When a description was changed both in a product's draft and in the library, publishing stops and asks which one to keep.
  - Only an upload that is used nowhere can be deleted, and a saved draft counts as a use. The site's own files cannot be deleted in Studio. Deleting warns when an earlier version of a product shows the picture.
  - Lists of pieces carry one quiet line, "The pictures are design visualizations", under the list instead of a mark on every card. A real photograph among them carries its own mark.
  - An upload left unfinished for a day is removed when anyone starts the next one.
  - The original file and its name are not kept, so the search finds words of the description, not file names. Whether a browser can play a film is tried in the browser of the person adding it, not on the server.
  - In a product's gallery the last of an even number of pictures takes the whole row.
- Choices made while building the editor (batch C), open to change:
  - Staff write drafts of pages, articles, questions and home sections, and start new articles and questions. Only the owner publishes, hides, deletes and changes the announcement.
  - Only questions can be deleted. The last text stays readable for the owner under the list, to be written again by hand. Pages and articles are hidden instead.
  - Publishing from a list also publishes the drafts that were waiting when the list was opened. What somebody saved after that is refused by name. "Show again" in an editor puts back what was published before and leaves a draft waiting.
  - Something hidden and shown again keeps its first publishing date. Staff may not change a picture's words once it was used in anything published, also while that is hidden.
  - An article's changed address leaves a redirect. It is a temporary one (307) on purpose: browsers remember a permanent one for good, and the owner may want the old address back. An article may take back its own former address, but not one that still leads to another article.
  - Articles and questions open in Studio by their id, so a link there survives a new address.
  - Hiding and the order of home sections are saved at once; words and pictures are drafted and published. The preview shows hidden and waiting sections too, and says so.
  - New arrivals shows pieces first published in the last 120 days and more than an hour after the first product of all (so the starting catalogue never counts), 2 to 8 of them. A piece shown there is passed over further down the home page, unless it is Featured.
  - An article shows its cover at the top of its own page. When its text begins with the same picture, it is shown once.
  - The Settings page holds two forms, the announcement first. Each is saved alone and has its own two-editors warning.
  - Topics are kept in one language until phase 5.
  - What the website shows is kept for a day and cleared at once by a change in Studio. A change made by hand in the database shows after about a day.
  - Known small things: "Save draft" accepts an address that is taken, and only Publish refuses it; a long title or question is typed in a field of one line.
- Choices made while building creations, testimonials and Instagram posts (batch D), open to change:
  - An unpublished creation or testimonial is never on the public site, also not while the site is private. Journal drafts are; a customer's words and photographs are not.
  - Publishing needs a source, the permission and an approval date, and only real photographs and films. A design visualization is refused in the editor, at publishing, at "Show again", and when somebody changes what a picture of a published entry shows in the library.
  - Deleting a creation or a testimonial takes its text, its history, its old addresses and its name in the activity log with it. Its pictures stay in the library until they are deleted there; the list names those that are used nowhere any more. Hiding keeps everything.
  - Staff write drafts. They see the Instagram posts that are shown and change nothing there.
  - Until the owner arranges them, creations stand by the day they were finished, the latest first. What is published after that goes on top. The order is changed on a page of its own.
  - The home page shows three creations (Featured ones first), one testimonial and three Instagram posts. While creations are there, they have the line "Personal stories. Artful forms.", and "One from each category" reads "A place to start."
  - Nothing is loaded from Instagram before the visitor presses "Show this post" or "Always show Instagram posts". The second choice stays in the visitor's browser.
  - Studio reminds the owner, with sentences to copy, while the privacy page says nothing about Instagram or about a customer's permission.
  - A large picture stands over the whole screen, in its own shape, never larger than the file.
  - On a creation's page a short story stands beside the picture and a long one (more than 280 characters beside a wide picture, 500 beside an upright one) below it. A piece with few pictures ends with a link to the shop.
  - In rows of pictures of different shapes, a picture may lose up to about a fifth of its height or width; the large view always shows the whole.
  - A testimonial said in Hindi or Gujarati: the English text is marked as translated in the line under the name ("translated from Gujarati"), by hand.
  - What a server error writes into the host's log never holds what somebody typed (`src/lib/log.ts`).
  - When the answer of the database is lost on the way, Studio says that it is not certain whether the change was made, and the website is made anew in any case. The sections of the home page and the products do this only at a second press.
- Choices made while building the work with orders (batch E), open to change:
  - The agreed price is for the whole order, all pieces together. It stands beside the website's price for one piece, which never changes.
  - An approval is recorded with the day and the way, and the start date also with the day on which the work begins. It can be taken back, with a written reason. A new agreed price opens the approval of the price again. Of two people who record the same approval the first one's entry stays.
  - An order added by hand has no public receipt, and no message is sent to the customer. Only a missing address can be filled in later, once. Its form carries a one-time id, so sending it again after a lost answer never adds it twice.
  - What is searched for in Orders stands sealed in the address, because it is often a name or a phone number.
  - The order card prints what the customer wrote as it is, also a name in an answer, and says so before printing. Without the tick the export leaves out names, phones, addresses, emails, answers and notes.
  - On the day a website order came in, its ID opens the customer's receipt with name, phone and address (for 24 hours, as the privacy page says). The ID is on the card and in every export. So nobody outside the studio should get either on that day.
  - An order that a staff member may not open and one that does not exist look the same.
  - The 90 days of an inquiry count from the last contact: closing, a staff note, and a change of the status, the price, an approval or the address. A hold, assigning and deleting the photos do not start them again.
  - The date needed is part of what the customer sent and never changes, so an order whose date was moved on the phone stays "late" until it is delivered. The new date goes into a note with a follow-up date. Batch G's "needs attention" list passes over a late order that has a follow-up date still to come. A field of its own can be added if the owner misses it.
  - Inquiries that stay "New" for months are never due for deletion. They belong in the same "needs attention" list.
  - The order card has five lines to write on, so that an order with many answers still fits on one A4 sheet.
  - Small points left open, none of which loses an order: text typed in a small window of the order page (price, reason, address) goes without a question when the page is reloaded; a broken picture chosen in the form for an order by hand shows an empty frame until it is refused; on a computer the right column of the order page ends before the left one.
  - The activity log is the only record of exports and deletions. Its screen shows them on their own, and a line about an order leads to the order's page, which answers also after its data is deleted.
- A session is checked against the clock, so `getCurrentStaff()` calls `io()` first: Studio pages are rendered for a real request only, never prepared ahead for a link.
- A public page with a changing address part (`[product]`, `[slug]`) exports `ensureStatic = "navigation"`. Without it, the first visitor after a change in Studio was handed the copy made at the last build (found in testing: an approved review or an edited answer appeared only on the second visit).
- No answer of the database may be kept between builds (`cache: "no-store"` in `src/db/client.ts`). Next.js keeps what a build fetched for a while, and a withdrawn creation came back with the next deploy (found in testing).
- Draft, preview and publish are separate steps. If two people edit the same record, the second is warned instead of overwriting.

## 12. Google

Nothing is listed until `SITE_INDEXABLE=true`. Studio, order forms, receipts, search, saved pieces and previews are never listed. Only published pages enter the sitemap. Per-page metadata, Open Graph images, Product and Organization structured data, hreflang for the three languages.

## 13. Quality bar

Lighthouse 90+ on mobile for Performance, SEO and Accessibility (measured in phase 6, with the pinned sequences as the main risk). `next/image` for the site's own files; uploads are plain images with ready-made copies, because the host's image service cannot pass the login lock. Tiptap is loaded only on the page and article editors. Lazy loading below the fold, GSAP only on pages that use it. Clean, typed, commented code. Unit tests for business rules, browser tests for the order flow and Studio login.

## 14. Phases

At the start of each page's design: reference research, recorded in the matrix. At the end of each phase: visual QA at the six widths, a short summary, how to test it, and a request for permission to deploy.

| Phase | Result | Status |
|---|---|---|
| 1. Foundation and design system | Tokens, fonts, icons, UI parts, full schema and migrations, language routes, style-guide page | Done; deployed to the private site |
| 2. Public pages | Reference research, then home (redesigned), shop with search and quick view, product, creations, journal, testimonials, FAQ, information and policy pages, saved pieces | Home, shop, collections, product, saved pieces, journal, questions, policies, contact, Our story, Process and Materials and care done. Creations and testimonials are built and appear when the first real entry is published |
| 3. Order flow and reviews | Order and custom forms, photo upload and storage, receipt, WhatsApp, review form, rate limits | Done and deployed to the private site; before that it was tried on a local stand-in database only, so the owner's first order on the private site is the first real one. Reviews appear once the owner approves them in Studio. Automated browser tests are not written yet; the browser checks used so far are hand-run scripts in `tests/e2e/manual` (see its README) |
| 4. Studio | Login and roles, orders, products, import, content screens, media, staff, settings, history, activity log | First part done and deployed to the private site: login and roles, first-owner setup, dashboard, orders (list, page, status, notes, follow-ups, assigning, photos), reviews, publish and hide for content, question editing, contact settings, staff accounts, activity log. Second part (products, batch A; photo and video library, batch B; the editor, questions, home sections and announcement, batch C; creations, testimonials and Instagram posts, batch D) done, and so are the order board, order card, orders added by hand, export and deleting a customer's data (batch E). Still to build: the website in Studio (batch W), Excel import, redirects, SEO check, language review, quick search, "needs attention" |
| 5. Languages and SEO | Hindi and Gujarati, sitemap, structured data, hreflang, redirects | Language addresses and switcher done; menus translated, page text still English |
| 6. Polish and performance | Full motion set, pause control, Lighthouse and accessibility pass, final visual QA and scorecard | First CSS animations done, and the hero heading rises line by line |

### Build list for the remaining work

Given by the owner on 31 December 2026. Built in this order, one batch at a time. A box is ticked only when the batch is finished: lint, typecheck, tests and build pass; new logic has unit tests; it works in a browser on the throwaway local database; every new page is checked at the six widths and logged in `docs/VISUAL_QA.md`; this plan and `README.md` are updated; the work is committed and pushed. Nothing here is deployed until the owner asks for it; batches A to E were asked for on 2 January 2027.

Phase 4, the rest of Studio:

- [x] **A. Products.** (Finished 1 January 2027.) List with search and filters; edit text, size, material, price, delivery days, featured, order; variants; pictures with drag-to-reorder and required alt text; the order-form questions; collections and categories; draft, preview, publish; edit history (latest 20); a warning when two people edit the same record.
- [x] **B. Photo and video library**, with the upload rules of section 8. (Finished 1 January 2027. Migration `0007`.)
- [x] **C. Editor** (Tiptap) for pages and journal articles; add and delete questions; home page sections; announcement bar. (Finished 1 January 2027. Migration `0008`.)
- [x] **D. Creations, testimonials and Instagram posts.** Studio screens and the public pages. They start empty and stay hidden until a real entry exists. No sample entries. (Finished 2 January 2027. Migration `0009`.)
- [x] **E. Orders.** Board view, printable order card, manual orders, CSV export (5,000 rows at most, logged), deleting a customer's data under the rules of section 7 (owner only; an open order or a hold stops it). (Finished 2 January 2027. Migration `0010`.)

- [ ] **W. The website in Studio** (asked for by the owner on 2 January 2027: "all content and page live view and edit option in Studio"). One screen shows the real website, every page of it, with the saved drafts in place. Press a text or a picture and its editor opens beside the page; the page follows. Every fixed text of the site (headings, buttons, labels, sentences of the forms) can be changed too, with draft, publish and history like everything else. Visitors' pages stay exactly as they are.
- [ ] **F. Excel import** of Rivya's own products, with a preview and an error report. Never `Resin_Products_Database.xlsx` or the resin guide.
- [ ] **G. Redirects, SEO check, language review screen, Ctrl K search**, and the dashboard's "needs attention" list.
- [ ] **H. Playwright tests** in `tests/e2e` for the order flow and Studio login.

Phase 5, languages and SEO (**paused by the owner since 2 January 2027**):

- [ ] Hindi and Gujarati for all fixed text, with matching Noto fonts.
- [ ] Hindi and Gujarati for all database text, each translation marked "needs review" in Studio until the owner has checked it.
- [ ] Sitemap, per-page metadata, Open Graph images, hreflang.
- [ ] Product and Organization structured data. Star ratings only from real approved reviews. Nothing is listed until `SITE_INDEXABLE=true`.

Phase 6, polish (**paused by the owner since 2 January 2027**):

- [ ] The full motion set of section 10.
- [ ] The "Pause effects" control, reduced motion, and heavy effects off on phones and slow connections.
- [ ] Lighthouse 90+ on mobile for Performance, SEO and Accessibility; WCAG AA. Then the accessibility page, loaded as a draft like the other policies.
- [x] A build with `SITE_INDEXABLE=true` and nothing published in the journal, the questions, the creations or the testimonials succeeds (tried in batch D; `src/lib/static-params.ts`).
- [ ] Final visual check of every page, and the scorecard in `docs/VISUAL_QA.md`.

## 15. Needed from the owner

- An official light version of the logo, if one exists.
- The hero film and other videos (they are still only on Google Drive; a zip upload is quickest). The hero film becomes a file of the site. Other films can be added in Studio: short ones, under 10 MB, because each one played counts towards the free database plan's monthly traffic.
- Real photos of finished pieces for Creations; Instagram post links; real testimonials with permission. They are entered in Studio. After adding the first Instagram post, open it once on the home page: whether it fits its frame could not be tried here, because Instagram is blocked where the site was built.
- Six additions to the privacy page: Instagram posts, the choice "Always show", a customer's words and photographs shown with permission, and three about orders (all that is kept of an order, orders by WhatsApp, phone or visit, and what stays after a deletion). Studio offers them ready to copy on the screens Instagram, Creations, Testimonials and Orders, Customers' data. Two of them are promises, so the owner should agree to them first: a customer's words and photographs are deleted when the permission is withdrawn, and downloaded order lists, printed order cards and the WhatsApp chat are deleted by hand when an order's data is deleted.
- The words of the two new home sections (New arrivals, From the journal), which can be changed under Content, Home page.
- Approval of the drafts: 120 journal articles, 120 questions, four policy pages and three information pages (answered 31 December 2026: bring them in as drafts, editable from Studio). The privacy draft was corrected for this site. When the order form was built the privacy draft was corrected again (photos travel only with an order; the receipt shows details for 24 hours); the owner should read it once more before publishing.
- The Google listing behind the map link is still named "Resin Riva" and shows the old phone number (+91 95108 91776); the owner confirmed +91 8320404132 is the right one. The listing is the owner's to update. The contact page prints the listing's address under the name Rivya Living Art.
- Settled by the owner on 31 December 2026 and in use: "Studio visits by appointment only" in place of the listing's "Open 24 hours"; "We usually reply within 24 hours."; the official Instagram account is @resinriva (linked on the contact page and in the footer).
- Review of the Hindi and Gujarati text. The first of it is written, in the menus only (`src/i18n/dictionaries/hi.json` and `gu.json`: Shop, Contact, Menu, Language, "Design visualization", "Price on request", "Ask on WhatsApp", "Page not found").
- Email, phone and map link for the contact page: given 31 December 2026 and in use.

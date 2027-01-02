# Rivya Living Art website

One Next.js project: the public website under `src/app/[locale]/(site)` (addresses start with `/en`, `/hi` or `/gu`) and the private admin area, Studio, under `src/app/studio`. **`docs/PLAN.md` is the final build plan: read it first.** It has the current state, every rule in detail, the schema, pages, motion and phases. `docs/HOSTING.md` covers hosting, `README.md` the folder map, `SKILLS.md` the design skills. Keep this file short: current rules only, no status notes.

## Project rules

- **Never deploy without the owner's permission.** Hosts rebuild when `main` changes, so do not push, merge or force anything onto `main`, and do not open a pull request, until the owner says to deploy. Save work on other branches only. This applies to Netlify, Vercel and any other host.
- The site must run unchanged on both Netlify and Vercel (see `docs/HOSTING.md`). Never import a host's own package (`@netlify/*`, `@vercel/*`) outside `src/lib/storage`, and keep host settings in config files, not in code.
- Free tools only: free hosting, Neon Postgres, a normal WhatsApp chat link. Do not add a paid service.
- This repository is public. Never commit `.env*` files, database exports, or customers' photos.
- Every Studio page, server action and data function calls `requireStaff()` from `src/lib/auth/session.ts` first. The layout and `src/proxy.ts` are not enough on their own.
- Customers' reference photos go to private storage and are shown only in Studio, never from `public/`.
- A public page with a changing address part (`[product]`, `[slug]`) exports `ensureStatic = "navigation"`, so a change made in Studio shows at the next visit. After changing data in a server action, call `updateTag()` for it.
- This project is separate from RivyaLivingArt2.0. It has its own Neon database (tables in `src/db/schema.ts`) and its own file storage. Never connect to, read from or write to the RivyaLivingArt2.0 database (`rivya_*` tables, the `rivya-netlify-recovery` Neon project) or its Vercel Blob store.
- Customers' photos and Studio uploads go through `src/lib/storage`. The default store is this site's own Neon database, so files are independent of the host.
- Product images are design visualizations. Keep that caption wherever they appear, and never present them as photographs of finished customer work.
- `Resin_Products_Database.xlsx` and the resin guide PDF list other companies' products and prices. They are market reference only and are never imported as Rivya products.
- The brand is Rivya Living Art (RLA is only the short form). All design follows the updated brand guide, `docs/brand/brand-guidelines-dark.md` (Dark Botanical Luxury): black and dark green backgrounds lead, midnight navy only in gradients, champagne gold accents, Pearl Ivory text; Bodoni Moda headings, Cormorant Garamond italic accent words, Manrope for everything else. The earlier light board is reference only. Tokens are in `src/styles/tokens.css`; never hard-code a colour, font, radius, shadow or z-index in a component. Build pages from the parts in `src/components/ui`; `/en/style-guide` shows every token and part working.
- Design rules from the owner, for every public page:
  - Sections blend into the sections above and below. No hard edges, divider lines or boxed colour bands between sections; use the `.canvas`, `.section` and `.glow-*` classes in `src/styles/tokens.css`.
  - Little blank space. Keep section padding at `--section-space`, and give a section a gradient or a darkened image background where it suits, never a flat empty area.
  - Use current techniques: CSS scroll-driven reveals (`.reveal`), hover lift and shine on cards (`.tilt-card`), the gold shimmer on accent words, a blurred glass header; GSAP for the larger hero and scroll scenes. Every animation must respect reduced motion and never hide content when unsupported.
  - Icons: Lucide for ordinary interface actions, and the custom Rivya icons in `src/components/icons` (resin drop, preserved flower, botanical leaf, resin piece, keepsake frame) for anything about the craft. Draw new custom icons on the same 24 px grid with a 1.5 stroke.
- Design process: before designing a page type, study at least three real examples and record them in `docs/DESIGN_REFERENCES.md`; references are for learning only, never copied, and never claimed as inspected if they could not be opened. Avoid the generic patterns listed in section 9 of the plan (repeated card grids, pill badges, random glows, default component styling, generic copy). A page is done only after the visual check in `docs/VISUAL_QA.md` at 360, 390, 768, 1024, 1440 and 1920 px.
- Prices are "Price on request", arranged on WhatsApp, unless a product has a price set.
- The site stays private (host login lock) until the owner says all work is complete. Do not remove that lock.
- Follow the phases in `docs/PLAN.md`. At the end of a phase, give a short summary and how to test it, and ask the owner before deploying.
- Never put test orders or test data in the live database. Use the throwaway local database (`npm run db:local`, see `docs/ORDER-FLOW.md`), a Neon branch, or the in-memory test database.
- Only one AI tool changes the code at a time. Work on a branch; a code change never deletes existing data, addresses, prices or images.
- Secrets (passwords, connection strings, keys) never go in code, chat or GitHub.
- Server code reports a failure with `logFailure()` from `src/lib/log.ts`, never `console.error`: a database error carries what was typed, such as a customer's name, into the host's log.
- Out of scope: online payments, customer accounts, PDF quotations, newsletter, copying products or prices from other websites.
- Order form, photo, privacy, Studio role and login rules are in sections 6, 7 and 11 of the plan. Validate every form and server action with Zod on the server.
- Written content (journal, FAQs, policy and information pages) lives in the database and is edited in Studio. A draft is shown, marked as a draft, only while the site is private (`SITE_INDEXABLE` not `true`); once the site is open only published content is shown. The starting drafts are in `db/seed/content` and are loaded only where the database has nothing.
- Reviews, testimonials, creations and Instagram posts are managed in Studio and start empty. Never write fake ones; a section with no content stays hidden. A customer's review is shown only after staff approve it.
- Text: fixed site text (menus, buttons, labels) goes in `src/i18n/dictionaries/en.json`, never in a component; read it with `getText()` from `src/i18n/server.ts`. Text the owner edits lives in the database as `{ en, hi, gu }`. Links inside the public site are built with `href("/shop")` so they keep the language.
- Database: change `src/db/schema.ts`, run `npm run db:generate`, then read the SQL and add data-moving statements by hand. A migration must keep existing rows, and gets a test in `tests/unit/database.test.ts` that runs it on the old shape of the data. Each migration runs as one transaction (`src/db/migrate.ts`).
- Business logic goes in `src/features/<topic>/`; pages in `src/app` stay thin.
- Install new packages at their latest version, and check that Next.js supports that version.
- Before finishing a change, run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.
- Use one design-direction skill per page (see `SKILLS.md`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

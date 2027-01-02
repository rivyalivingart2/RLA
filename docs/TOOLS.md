# Tools and services

Versions installed on 30 December 2026. `package.json` is the source of truth.

## Installed now

| Purpose | Tool | Version |
|---|---|---|
| Framework | Next.js (App Router, Turbopack, Cache Components) | 16.5.3 |
| Page building | React | 19.3.1 |
| Language | TypeScript | 6.0.3 |
| Styling | Tailwind CSS with its Turbopack loader | 4.3.5 |
| Database access | Drizzle ORM + drizzle-kit, Neon serverless driver | 0.45.4 / 0.31.11 / 1.2.2 |
| Form checking | Zod | 4.6.7 |
| Interface parts | Radix UI (dialog, accordion, menu, popover), class-variance-authority, tw-animate-css, Lucide | 1.10.1 / 0.7.1 / 1.5.0 / 1.97.0 |
| Dragging in Studio | dnd-kit (core, sortable, utilities): every list that is put in order by dragging, and the cards of the order board | 6.3.1 / 10.0.0 / 3.2.2 |
| Studio text editor | Tiptap (core, react, pm, starter-kit, extensions), loaded only in the page and article editors | 3.35.4 |
| Fonts | Bodoni Moda, Cormorant Garamond, Manrope, Geist: files in `src/fonts`, all open source | |
| Code checks | ESLint + eslint-config-next | 10.17.0 / 16.5.3 |
| Tests | Node's built-in test runner with tsx; PGlite as the in-memory test database | Node 22 / 4.23.18 / 0.6.4 |

TypeScript 7.1.2 is the newest release, but Next.js's lint tooling supports TypeScript below 6.1, so 6.0.3 is the newest that works.

`npm audit` reports 4 moderate findings. All come from an old esbuild copy inside drizzle-kit, a tool used only on the developer's computer. Nothing from it is part of the live site.

## Added when the feature is built

Each is installed at its newest version at that time: GSAP with ScrollTrigger for animation, Playwright for browser tests, an Excel reader for imports.

Sharp (0.35.6) was added in phase 3. It checks, shrinks and re-saves customers' reference photos on the server.

## Services (all on free plans)

| Service | Used for | Note |
|---|---|---|
| GitHub | Code | This repository is public |
| Netlify | Hosting the site and Studio | Accounts created since September 2025 get 300 credits a month on the Free plan, and one production deploy costs 15. Check which plan your account is on |
| Neon | Database | Free plan |
| WhatsApp | Order alerts | Normal chat link, no paid API |

## Kept separate from the previous website

This site shares nothing with the RivyaLivingArt2.0 project.

| | Previous website | This website |
|---|---|---|
| Database | Neon project `rivya-netlify-recovery` | Neon project `rla-website` |
| Customers' photos | Vercel Blob | This site's own Neon database, through `src/lib/storage` (independent of the host) |
| Product images | In that repo | Copied into `public/media/` here |

`rla-website` holds the full set of tables since the first deploy on 31 December 2026, with 120 products and the draft texts. `npm run db:setup` runs before every build: it applies migrations that are new, and loads the starting products and texts only where there are none.

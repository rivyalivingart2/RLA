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
| Code checks | ESLint + eslint-config-next | 10.17.0 / 16.5.3 |
| Tests | Node's built-in test runner with tsx | Node 22 / 4.23.18 |

TypeScript 7.1.2 is the newest release, but Next.js's lint tooling supports TypeScript below 6.1, so 6.0.3 is the newest that works.

`npm audit` reports 4 moderate findings. All come from an old esbuild copy inside drizzle-kit, a tool used only on the developer's computer. Nothing from it is part of the live site.

## Added when the feature is built

Each is installed at its newest version at that time: Radix UI (shadcn/ui style) and Lucide for interface parts, GSAP with ScrollTrigger for animation, Tiptap for the Studio text editor, Sharp for image processing, Playwright for browser tests, an Excel reader for imports.

## Services (all on free plans)

| Service | Used for | Note |
|---|---|---|
| GitHub | Code | This repository is public |
| Netlify | Hosting the site and Studio | Accounts created since September 2025 get 300 credits a month on the Free plan, and one production deploy costs 15. Check which plan your account is on |
| Neon | Database | Free plan |
| WhatsApp | Order alerts | Normal chat link, no paid API |

## Open decision: where customers' photos are stored

The old site keeps private photos in Vercel Blob. Netlify's Free plan includes Blob storage, so the simplest setup is to store new photos there and copy the old ones across. Then hosting and photos sit in one account. Until that copy is done, the Vercel account must not be deleted.

# Rivya Living Art website

The public website and the private admin area ("Studio") in one Next.js project. They share the same code, database and hosting; Studio is everything under `/studio`.

Built so far: the home page, the Creations list and all 120 product pages, from the starting catalogue in `db/seed`. This site has its own database and file storage, separate from the previous website. Still placeholders: the order form, Gallery, About and every Studio page.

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
| `npm run db:setup` | Apply migrations and load the starting catalogue if the database is empty (Netlify runs this before each build) |

## Folder map

```
.
├── src/
│   ├── app/                        Pages (the folder path is the web address)
│   │   ├── (site)/                 PUBLIC WEBSITE
│   │   │   ├── page.tsx            /                    Home
│   │   │   ├── products/           /products            Product list
│   │   │   │   └── [slug]/         /products/<name>     One product
│   │   │   ├── order/              /order               Order form
│   │   │   │   └── [orderCode]/    /order/<code>        Order saved + WhatsApp button
│   │   │   ├── gallery/            /gallery
│   │   │   ├── about/              /about
│   │   │   └── contact/            /contact
│   │   ├── studio/                 STUDIO (admin, private)
│   │   │   ├── login/              /studio/login
│   │   │   └── (panel)/            Pages that need a login
│   │   │       ├── page.tsx        /studio              Dashboard
│   │   │       ├── orders/         /studio/orders       All orders, and one order
│   │   │       ├── products/       /studio/products
│   │   │       ├── media/          /studio/media        Photos and videos
│   │   │       ├── pages/          /studio/pages        Edit page text
│   │   │       ├── staff/          /studio/staff
│   │   │       └── settings/       /studio/settings
│   │   ├── layout.tsx              Frame shared by every page
│   │   ├── globals.css             Colours, fonts, global styles
│   │   ├── robots.ts, sitemap.ts   For Google
│   │   └── not-found.tsx           404 page
│   ├── components/
│   │   ├── ui/                     Buttons, inputs, dialogs (shared)
│   │   ├── site/                   Header, footer and other public-site parts
│   │   └── studio/                 Sidebar and other Studio parts
│   ├── features/                   Business logic, one folder per topic
│   │   ├── orders/                 Order form rules + WhatsApp message
│   │   ├── products/
│   │   ├── media/
│   │   └── staff/
│   ├── db/                         Database connection and tables
│   ├── lib/                        Small shared helpers (login session, site settings)
│   ├── i18n/                       English, Hindi, Gujarati text
│   └── proxy.ts                    Sends logged-out visitors away from /studio
├── public/
│   ├── brand/                      Logo and icons
│   ├── fonts/                      Brand typefaces and their licences
│   ├── media/                      Product images (same paths the database uses)
│   └── videos/                     Site videos
├── db/
│   ├── migrations/                 Database change history
│   ├── seed/                       Starting catalogue, loaded by `npm run db:setup`
│   └── legacy/                     Old-site exports (never committed)
├── tests/{unit,e2e}/
├── docs/                           PLAN.md, HOSTING.md, ORDER-FLOW.md, TOOLS.md
├── .claude/skills/                 Design and development skills (see SKILLS.md)
└── .env.example                    The settings the site needs
```

## Rules that keep it safe

- Real keys and passwords live only in `.env.local` and in Netlify's settings, never in git.
- This repository is public. Database exports and customers' photos must never be committed.
- Every Studio page calls `requireStaff()` before it shows anything.

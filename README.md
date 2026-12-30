# RLA resin website

The public website and the private admin area ("Studio") in one Next.js project. They share the same code, database and hosting; Studio is everything under `/studio`.

This is the folder structure only. Pages show placeholder text until the old database, images and videos are added.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the site on your computer |
| `npm run build` | Build the site the way Netlify does |
| `npm run lint` | Find code mistakes |
| `npm run typecheck` | Check types |
| `npm test` | Run the unit tests |
| `npm run db:pull` | Read the tables of the Neon database into `src/db/schema.ts` |
| `npm run db:generate` / `db:migrate` | Create and apply database changes |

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
│   ├── images/{brand,products,gallery}/   Site photos
│   └── videos/                     Site videos
├── db/
│   ├── migrations/                 Database change history
│   └── legacy/                     Old-site exports (never committed)
├── tests/{unit,e2e}/
├── docs/                           ORDER-FLOW.md, TOOLS.md
├── .claude/skills/                 Design and development skills (see SKILLS.md)
└── .env.example                    The settings the site needs
```

## Rules that keep it safe

- Real keys and passwords live only in `.env.local` and in Netlify's settings, never in git.
- This repository is public. Database exports and customers' photos must never be committed.
- Every Studio page calls `requireStaff()` before it shows anything.

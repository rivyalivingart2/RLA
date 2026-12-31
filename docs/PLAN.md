# Rivya Living Art build plan (final)

Status: final. Approved by the owner on 31 December 2026, with the brand guide as the design source and with reviews, blog, new creations, testimonials and Instagram posts added, all managed in Studio. Phase 1 is in progress.
Already in place: the repo, the `rla-website` Neon database with 120 products, the `rla2` Netlify site, and a first version of the home, shop and product pages.

## 1. Folder structure

```
src/
├── app/
│   ├── [locale]/(site)/         Public pages, under /en, /hi and /gu
│   ├── studio/                  Admin area (login + private pages)
│   ├── api/                     Only where a page cannot do the job (private photo download)
│   ├── layout.tsx, not-found.tsx, robots.ts, sitemap.ts
│   └── opengraph-image.tsx      Share image
├── styles/
│   ├── tokens.css               Colours, type scale, spacing, radius, shadows
│   └── motion.css               Durations, easings, reduced-motion rules
├── components/
│   ├── ui/                      Radix + shadcn-style parts (button, dialog, select ...)
│   ├── site/                    Header, footer, product card, gallery, language switcher
│   ├── motion/                  GSAP pieces, loaded only on pages that use them
│   └── studio/                  Sidebar, tables, editor, uploader
├── features/                    Business logic, one folder per topic
│   ├── products/  orders/  reviews/  blog/  creations/  testimonials/  instagram/
│   ├── media/  pages/  staff/  settings/  import/
├── db/                          schema.ts, client.ts, seed.ts
├── i18n/                        config.ts + dictionaries/{en,hi,gu}.json
├── lib/                         auth, storage (Netlify Blobs), validation helpers, utils
└── proxy.ts                     Protects /studio, picks the language
public/      brand/ fonts/ media/ videos/
db/          migrations/ seed/
scripts/     db-setup.ts
tests/       unit/ e2e/
docs/        PLAN.md ORDER-FLOW.md TOOLS.md
```

Next.js 16 calls the middleware file `proxy.ts`; it does the job the brief calls "middleware".

## 2. Database schema (Neon project `rla-website`)

Text shown to visitors is stored per language as `{ en, hi, gu }`.

| Table | Holds | Main columns |
|---|---|---|
| `categories` | Shop categories | slug, name (3 languages), sort order |
| `products` | One row per product | slug, category, name / subtitle / story / material (3 languages), dimensions, base price (may be empty), delivery days, visible, featured, sort order |
| `product_variants` | Sizes and options | product, label, price, sort order, active |
| `product_images` | Product photos, ordered | product, media, sort order |
| `product_fields` | Customization questions on the order form | product, label (3 languages), type, options, required |
| `media` | Every image and video | where it is stored (public file or private blob), alt text, width, height, size, type |
| `orders` | One row per order | order ID, status, product + variant (name and price copied in), customization, answers, date needed, customer name, phone, address, language |
| `order_photos` | Customer reference photos | order, private blob key, type, size |
| `order_notes` | Staff notes on an order | order, staff, text |
| `order_events` | Status history and recent activity | order, staff, from status, to status, time |
| `pages` | About, FAQ, policy pages | slug, title and Tiptap body (3 languages), published |
| `home_sections` | Editable blocks of the home page | key, content (3 languages), visible, sort order |
| `reviews` | Product reviews | product, customer name, rating 1 to 5, text, optional photo, status (pending / approved / hidden), source (website / added by staff) |
| `testimonials` | Customer testimonials about the studio as a whole | name, city, text (3 languages), optional photo, visible, sort order (starts empty) |
| `creations` | Newly finished resin pieces, with real photos | slug, title and description (3 languages), date made, linked product, visible, featured |
| `creation_images` | Photos of a creation, ordered | creation, media, sort order |
| `blog_posts` | Blog articles | slug, title, excerpt and Tiptap body (3 languages), cover image, published date, status (draft / published) |
| `instagram_posts` | Instagram posts and reels shown on the site | post link, caption, sort order, visible |
| `staff` | Studio users | login, name, password hash (argon2id), role (owner / staff), active |
| `staff_sessions` | Open logins | token hash, staff, expires |
| `login_attempts` | Login rate limiting | login, IP hash, time |
| `site_settings` | One row | WhatsApp number, social links, announcement bar (3 languages) |

Order statuses: new, confirmed, making, shipped, delivered, cancelled.
22 tables in all. The six that exist today are changed with migrations; the 120 products are kept.

How the new parts work:

- **Reviews**: a customer writes a review on the product page. It is saved as pending and appears only after a staff member approves it in Studio. Staff can also add a review received on WhatsApp or Instagram. Star ratings reach Google only from real, approved reviews.
- **New creations**: real photos of pieces you have just finished, separate from the product catalogue. Each can link to the product it was based on.
- **Instagram**: staff paste the link of a post or reel in Studio and the site shows Instagram's own embed. Reading your feed automatically needs Meta's developer approval, so it is not part of this plan.
- **New products**: added in Studio one by one or by Excel import. The newest ones appear in a "New arrivals" row on the home page and the shop can be sorted by newest.

## 3. Page list

Public (each under `/en`, `/hi`, `/gu`; `/` sends visitors to their saved language):

| Address | Page |
|---|---|
| `/` | Home: hero, featured collections, new arrivals, new creations, how it's made, custom order call-out, testimonials, Instagram posts, latest blog posts |
| `/shop` | All products with category filter, search and sort |
| `/shop/[product]` | Gallery with zoom, price, variants, customization, delivery time, reviews with a write-a-review form, related products |
| `/shop/[product]/order` | Order form for that product |
| `/custom-order` | Order form for a fully custom piece |
| `/creations`, `/creations/[slug]` | New resin art creations: photo gallery and one creation |
| `/blog`, `/blog/[slug]` | Blog list and one article |
| `/testimonials` | All testimonials |
| `/order/[orderId]` | Confirmation with the order ID and the WhatsApp button |
| `/about`, `/contact`, `/faq` | Content pages |
| `/policies/[slug]` | Shipping, returns, privacy, terms |

Studio (English only, all private):

| Address | Page |
|---|---|
| `/studio/login` | Login |
| `/studio` | Dashboard: new orders, due soon, recent activity |
| `/studio/orders`, `/studio/orders/[id]` | List with filters; one order with photos, notes, status |
| `/studio/products`, `/new`, `/[id]` | List; create and edit with variants, images, 3 languages |
| `/studio/products/import` | Excel import with preview and error report |
| `/studio/reviews` | Approve, hide or add product reviews |
| `/studio/creations` | Add and edit new creations with photos |
| `/studio/blog` | Write and publish blog posts (Tiptap) |
| `/studio/testimonials` | Add, order and hide testimonials |
| `/studio/instagram` | Add, order and hide Instagram posts |
| `/studio/pages`, `/studio/pages/[slug]` | Home sections and content pages (Tiptap) |
| `/studio/media` | Media library |
| `/studio/staff` | Staff (owner only) |
| `/studio/settings` | WhatsApp number, social links, announcement bar |

The current `/products` addresses will redirect to `/shop`.

## 4. Design tokens

Source: the owner's brand guide, `docs/brand/brand-guidelines.jpg`. The tokens live in `src/styles/tokens.css` and `src/styles/motion.css`.

| Token | Value | Use |
|---|---|---|
| Forest Green | `#1F3B2E` | Text, buttons, dark bands, footer |
| Champagne Gold | `#C9A879` | Accent on forest green, lines, decoration |
| Soft Beige | `#F7F3EB` | Page background |
| Warm Taupe | `#A89B8C` | Borders and decoration |
| Gold ink (derived) | `#85673B` | Gold for text on beige (contrast 4.7) |
| Taupe ink (derived) | `#685E54` | Secondary text on beige (contrast 5.7) |
| Paper (derived) | `#FFFDF9` | Cards and form fields |
| Danger | `#9C2F22` | Errors |

Champagne Gold and Warm Taupe are too pale to read as text on Soft Beige (contrast 2.0 and 2.5; WCAG AA needs 4.5), so the two darker "ink" shades carry text and the brand colours carry decoration.

Type: Playfair Display for headings, Montserrat for body text and for the small spaced-capital labels, as on the brand guide. Both are open source and served from `src/fonts`. This replaces the Instrument Serif / Inter / JetBrains Mono set named in the original brief.

| Step | Size (phone to desktop) | Use |
|---|---|---|
| display | 44 to 88 px | Hero |
| h1 | 36 to 60 px | Page titles |
| h2 | 28 to 44 px | Sections |
| h3 | 22 to 28 px | Cards |
| body | 16 to 18 px | Text |
| small | 14 px | Notes |
| label | 12 px capitals, wide spacing | Eyebrows |

Spacing: 4 px base (4, 8, 12, 16, 24, 32, 48, 64, 96, 128). Section padding 64 px on phones, 128 px on desktop. Content width 1280 px; text width 65 characters.
Shape: square corners on images, 2 px radius on controls, minimum 48 px touch targets.
Motion: 200 ms for hovers, 500 ms for reveals, 900 ms for the hero; one "pour" easing `cubic-bezier(0.22, 1, 0.36, 1)`. With reduced motion on, content appears with no movement.

## 5. Phases

One merge to `main` per phase, so each phase costs one Netlify deploy.

| Phase | Result | How you test it |
|---|---|---|
| 1. Foundation and design system | Tokens, fonts, UI parts, full schema, language routes | A style-guide page on the site |
| 2. Public pages | Home, shop, product, creations, blog, testimonials and content pages with real data | Browse the site on your phone |
| 3. Order flow and reviews | Order form, photo upload, database save, WhatsApp, confirmation; write-a-review form | Place a test order and write a test review |
| 4. Studio | Login, orders, products, import, reviews, creations, blog, testimonials, Instagram, pages, media, staff, settings | Log in, manage the test order, approve the test review, publish a post |
| 5. Languages and SEO | Hindi, Gujarati, sitemap, structured data, hreflang | Switch language; check Google's rich results test |
| 6. Polish and performance | Motion, Lighthouse 90+, accessibility pass | Lighthouse report for the phone view |

## 6. Where the brief and the real data differ

- **Prices**: decided. Products show "Price on request" and the price is arranged on WhatsApp. A product can still be given a price in Studio later.
- **Reviews, testimonials, creations and blog** start empty. Each section stays hidden on the site until real content is added in Studio. Nothing is invented to fill them.
- **Instagram**: the post and reel links are added in Studio.
- **Product images** are AI design visualizations. They keep that caption. Real photos of finished pieces can be added in Studio.
- **Hindi and Gujarati**: translations will be drafted and need a native speaker's review.
- **Policy pages**: the actual shipping, return and payment terms are needed; they will not be invented.
- **Lighthouse 90+** is a target that is measured in phase 6, not a promise made in advance. Scroll-pinned video and GSAP are the main risk on mid-range phones.
- **TypeScript** is 6.0.3, the newest version Next.js supports.
- **Private until launch**: the site stays behind the Netlify team login while it is being built. It goes public on a new domain when all work is complete.

# Design references

The owner's full reference library is in `docs/design-references/CRAFT-reference-library.md`: inspiration galleries, real premium sites, dashboard examples, component and animation libraries, type and colour tools, and design systems.

**It is used for reference only.** Study how good sites solve a problem, then design Rivya's own answer inside the brand guide. Never copy a layout, text, image or component wholesale.

## Shortlist for Rivya Living Art

| Part of the site | Look at first |
|---|---|
| Overall art direction | Awwwards, ERA Residence (era-residence.com) |
| Luxury product presentation | Aesop (aesop.com), Polène (polene-paris.com) |
| Animated hero heading | React Bits (reactbits.dev), GSAP (gsap.com) |
| Image gallery | Codrops (tympanus.net/codrops) |
| Product cards and shop pages | Commerce Cream (commercecream.com), Baymard (baymard.com) |
| Navigation | SiteInspire (siteinspire.com) |
| Studio layout and density | Linear (linear.app), Vercel dashboard |
| Studio product and order management | Shopify Admin, Shopify Polaris (polaris.shopify.com) |
| Studio components | shadcn/ui (ui.shadcn.com), Kibo UI (kibo-ui.com) |

Public site direction: luxury editorial, cinematic, photography-led. Studio direction: professional, compact, functional, calm.

## Rules for using references

1. Before designing a page type (home, shop, product, order form, a Studio screen), look at real examples of that page: at least three live sites or apps, chosen for that page, not the same ones every time.
2. Write what was learned in the matrix below before building.
3. Never say a site or repository was inspected if it could not be opened. Record it as "not reachable" and pick another.
4. Many listed libraries have paid parts or need an account (for example Tailwind Plus, Untitled UI, Shadcn Blocks, Mobbin). Looking is free; code may be used only if it is free, its licence allows it, and it is restyled to the brand tokens. Record the licence.
5. Do not add a library that does the same job as one already installed.

## Reference matrix

| Date | Page or component | Reference and URL | What was observed | Principle taken | How it is adapted for Rivya | Licence note |
|---|---|---|---|---|---|---|
| 31 Dec 2026 | Style-guide page | GOV.UK Design System, type scale. design-system.service.gov.uk/styles/type-scale | One table per screen size with the columns point on the scale, used by, font size, line height. Short guidance first: start from an existing style. | A type size is listed with the name of the thing that uses it, not as a bare number. | Each type role is shown at its real size beside its name, its size range and the class that applies it. | Looked at only; no code used |
| 31 Dec 2026 | Style-guide page, motion | Carbon Design System, motion. carbondesignsystem.com/elements/motion/overview | Durations in a three-column table: token, what it is for, milliseconds. Two kinds of motion: quiet for tasks, expressive for big moments. | Durations are chosen by purpose. Work screens get the quiet kind. | The motion table lists purpose, time and token. Studio is kept calm; the public site keeps the expressive moments. | Looked at only; no code used |
| 31 Dec 2026 | Style-guide page | GOV.UK brand guidelines, typography. brand.design-system.service.gov.uk/typography | A short page per brand topic, reached from one menu of topics. Type shown as pictures of each weight and its character set. | One menu of chapters; each chapter stands alone. | A chapter list (sticky at the side on desktop, a row of links on a phone). Specimens are live text, so they always match the site. | Looked at only; no code used |
| 31 Dec 2026 | Style-guide page | Shopify Polaris, colour tokens. polaris.shopify.com/tokens | Not reachable: the address now redirects to shopify.dev. | None taken. | | |
| 31 Dec 2026 | Style-guide page | Atlassian Design System, colour. atlassian.design/foundations/color-new | Not reachable: the page body did not load. | None taken. | | |
| 31 Dec 2026 | Home | Aesop. aesop.com | Read as text (pictures not seen). A text-led hero with one sentence and one button; then about a dozen short sections, each one heading, a sentence or two and one link; categories offered as a plain row of text tiles. | One idea and one action per section. Categories can be plain words. | Each home section has one heading, at most two sentences and one button. The category pills are gone; categories are text links inside their collection. | Looked at only; no code used |
| 31 Dec 2026 | Home | Polène. polene-paris.com | Read as text. Almost no copy: a campaign picture, a product strip, a heading and a button. No making story on the home page. | Let pictures carry the page; keep words few. | The hero is one picture across the whole screen with the brand heading over it. Body copy is one sentence. | Looked at only; no code used |
| 31 Dec 2026 | Home | ERA Residence. era-residence.com | Read as text. Full-width pictures and video, text of one heading and one to three sentences, picture and text swapping sides down the page, one repeated call button. | Alternate picture and text; repeat a single action. | The three collections are rows that swap sides. The round WhatsApp button stays in the corner of every page. | Looked at only; no code used |
| 31 Dec 2026 | Shop | Aesop, Hand and Body category. aesop.com/us/c/body-hand | Read as text. Short editorial blocks sit between products. A tile is a name, a line of description and a price. | A tile needs only what helps choose. A collection deserves a sentence of introduction. | Tile: picture, name, what it is, price or "Price on request". Each collection page opens with its own sentence. | Looked at only; no code used |
| 31 Dec 2026 | Shop | Baymard Institute, product lists and filtering. baymard.com/blog/current-state-product-list-and-filtering | Eight practices from their testing, among them: several choices within one filter, applied filters shown in one place and easy to remove, a small set of useful sort orders. | Filters narrow, sorting orders; show what is applied. | Several categories or sizes can be ticked at once. Applied filters appear above the list, each removable, with "Clear all". Price sorting appears only once a product has a price. | Looked at only; no code used |
| 31 Dec 2026 | Shop | Baymard Institute, filter layout. baymard.com/learn/ecommerce-filter-ui | On a phone: filters in a sheet opened from a clear button, closed with a "show results" button. On desktop: a sidebar that stays in view. Applied filters stay visible. | Different filter layout for phone and desktop, same choices. | Phone: a Filters button opens a sheet from the bottom edge, closed with "Show 24 designs". Desktop: the filters stay beside the list. | Looked at only; no code used |
| 31 Dec 2026 | Product | Polène, Numéro Un. eng.polene-paris.com/products/numero-un-bruyere | Read as text. Name and price first, one line of description, then details in labelled parts (description, size, materials, delivery). Making is a short list, not a story. | Name, price and one action come before any detail. | Name, price and the button sit beside the pictures and stay in view on desktop; the facts follow as a short list. | Looked at only; no code used |
| 31 Dec 2026 | Product | Falu Studios, Art River Table. art.falustudios.com/works/table/art-river-table | A made-to-order piece: title, year, materials, dimensions, a short note, then a plain statement that it is made to order and what can be changed, with a quote button. | Say plainly that the piece is made to order and what is decided with the customer. | "What we settle with you" lists the real questions of that product's order form, under the pictures. | Looked at only; no code used |
| 31 Dec 2026 | Product | Wescover, a custom river table. wescover.com/p/clear-epoxy-river-table-by-ironscustomwood--PBknITEWAq | Price range, making time, size and leg choices, an "ask the creator" route, and a promise of progress photos. | A made-to-order page must offer a way to ask before buying. | "Ask on WhatsApp" is the main button, with the note that the price is confirmed once size and details are agreed. Making time is shown only when a product has one set. | Looked at only; no code used |

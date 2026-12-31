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

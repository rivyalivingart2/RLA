# Starting catalogue

`catalogue.json` holds the 120 products this site starts with, and `media.json` the captions of their images. They were copied once from an export of the previous website (27 October 2026). No customer data is in these files.

This site has its own database and does not connect to the previous one. `npm run db:setup` copies these products into this site's tables (`products`, `categories`, `media`, `product_images`, `product_fields`), in one step, only when the `products` table is empty. `media.json` is not loaded; it is kept as a record of the old site's captions. After that the database is the source of truth and products are edited in Studio.

## Starting written content (`content/`)

| File | Holds | Came from |
|---|---|---|
| `faqs.json` | 120 questions and answers in 12 topics | The previous website's repository (`docs/editorial-production/m9/batches`, commit `2c3c0531773b`) |
| `journal.json` | 120 journal articles in the same 12 topics | Same place |
| `pages.json` | Four policy pages: delivery, returns, privacy, terms | The previous website's `src/lib/operating-policies.ts`, with the privacy page corrected for this site (host, cookies, the contact map, Instagram posts, published words and photographs of customers, and orders that are added by hand or deleted). The last three are also in the code, for the owner to copy into a page that was loaded before them: `src/features/instagram/rules.ts`, `src/features/creations/consent.ts` and `src/features/orders/privacy.ts` |
| | Three information pages: Our story (`about`), Process, Materials and care | The previous website's `src/lib/shop-editorial.ts`, word for word. Materials and care joins its Materials page and its Care page |
| `settings.json` | Phone, email, WhatsApp number, Instagram link, address, visiting hours, reply time and map for the contact page | Given by the owner on 31 December 2026. The address is the one on the owner's Google Maps listing, read that day |

The previous website's files say these articles and answers were drafted by an AI tool and not yet approved by a person, so all of it is loaded as **drafts**. `npm run db:setup` loads the FAQs and the journal only into an empty table, a page only if no page has its address, and a contact detail only where none is saved and the contact details were never saved in Studio. Nothing already in the database is changed, and nothing the owner took away in Studio comes back. The previous website's database was not read.

When `DATABASE_URL` is not set, the site shows this file directly, so it still builds and runs on a computer with no database connection.

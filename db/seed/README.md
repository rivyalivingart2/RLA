# Starting catalogue

`catalogue.json` holds the 120 products this site starts with, and `media.json` the captions of their images. They were copied once from an export of the previous website (27 October 2026). No customer data is in these files.

This site has its own database and does not connect to the previous one. `npm run db:setup` copies these products into this site's tables (`products`, `categories`, `media`, `product_images`, `product_fields`), in one step, only when the `products` table is empty. `media.json` is not loaded; it is kept as a record of the old site's captions. After that the database is the source of truth and products are edited in Studio.

When `DATABASE_URL` is not set, the site shows this file directly, so it still builds and runs on a computer with no database connection.

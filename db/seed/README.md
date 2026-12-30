# Catalogue snapshot

`catalogue.json` holds the 120 published products and `media.json` the captions of their images, copied from the old Rivya database on 27 October 2026. No customer data is in these files.

The site reads products from the database when `DATABASE_URL` is set. Without it, it shows this snapshot, so the site still builds and runs on a computer with no database connection.

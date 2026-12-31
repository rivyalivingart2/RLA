# Order flow

What happens when a customer orders, and where the code for each step lives.

| Step | What happens | Code | Status |
|---|---|---|---|
| 1 | Customer opens a product and presses Order | `src/app/[locale]/(site)/shop/[product]/` | Page built; until the form exists its button opens a WhatsApp chat about the piece |
| 2 | Customer fills the form: customization, reference photos, date needed, name, phone, address | `src/app/[locale]/(site)/shop/[product]/order/` | To build (phase 3) |
| 3 | The server checks every field | `src/features/orders/schema.ts` | Draft, done |
| 4 | Reference photos are saved to private storage | `src/features/media/` | To build |
| 5 | The order is saved to the database with a short order code and the product name and price at that moment | `src/features/orders/` | To build |
| 6 | The customer lands on the receipt page | `src/app/[locale]/(site)/order/[orderId]/` | To build (phase 3) |
| 7 | A button opens WhatsApp with the full order typed in, addressed to the shop's number | `src/features/orders/whatsapp.ts` | Done, tested |
| 8 | The order appears in Studio with its photos and a status | `src/app/studio/(panel)/orders/` | Placeholder |

The tables for all of this exist (`orders`, `order_photos`, `order_notes`, `order_events`, `stored_files`, `rate_limits` in `src/db/schema.ts`). The exact rules for each field are in section 6 of `docs/PLAN.md`; `src/features/orders/schema.ts` is an early draft and is rewritten to those rules in phase 3.

## What the WhatsApp message contains

Order code, product, price, customization, date needed, customer name, phone, address, number of photos, and a link to the order in Studio.

## Limits of the free WhatsApp method

The site uses a normal `wa.me` chat link, which costs nothing.

- The message reaches the shop only when the customer presses Send in WhatsApp. If they close the page first, no message arrives. The order is still saved, because saving happens before the link is shown.
- A chat link cannot attach photos. The message carries a link to the order in Studio, where the photos are.

So Studio is the complete record, and WhatsApp is the alert. Sending the message with no action from the customer needs the WhatsApp Business API, which is a separate setup from Meta.

## Privacy

- Reference photos go to private storage, never to `public/`. They are shown only inside Studio, after login.
- The confirmation page address contains the order code, so order codes must be random and hard to guess.

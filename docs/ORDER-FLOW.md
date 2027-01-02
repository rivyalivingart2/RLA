# Order flow

What happens when a customer orders, and where the code for each step lives.

| Step | What happens | Code | Status |
|---|---|---|---|
| 1 | Customer opens a product and presses "Order this piece" (or "Start a custom order" on the home page) | `src/app/[locale]/(site)/shop/[product]/` | Done |
| 2 | Customer fills the form in three steps: the piece (the product's own questions, notes, up to 3 photos), delivery (date needed, address), their details (name, phone, email, consent) | `src/components/site/order-form.tsx`, pages `shop/[product]/order/` and `custom-order/` | Done |
| 3 | The server checks every field again, whatever the browser sent | `src/features/orders/schema.ts`, `src/features/orders/actions.ts` | Done, tested |
| 4 | Each photo is checked by its contents, shrunk to 1,800 px at most, re-saved as WebP and stored privately | `src/features/media/images.ts`, `src/lib/storage/` | Done, tested |
| 5 | The order, its photos and its first history line are saved together, with a random order ID and the product's name and price at that moment | `src/features/orders/save.ts` | Done, tested |
| 6 | The customer lands on the receipt page | `src/app/[locale]/(site)/order/[orderId]/` | Done |
| 7 | A button opens WhatsApp with the full order typed in, addressed to the shop's number; another copies the same text | `src/features/orders/whatsapp.ts` | Done, tested |
| 8 | The order appears in Studio with its photos, a status, notes and a history. The owner sees every order; staff see the ones assigned to them | `src/app/studio/(panel)/orders/`, `src/features/orders/studio.ts`; photos are served only to logged-in staff by `src/app/studio/files/` | Done, tested on the local database; the first version is deployed to the private site |
| 9 | Studio takes it from there: the board, the agreed price, the customer's approval, the order card, and at the end deleting the customer's data | See "What Studio does with an order" below | Done; tried on the throwaway local database |

The rules for each field are in section 6 of `docs/PLAN.md` and live in one place in the code: `orderLimits` and `checkOrder` in `src/features/orders/schema.ts`.

## Details worth knowing

- **Questions.** A product's own questions come from `product_fields`. Two of them, "Delivery city" and "Preferred timing", are not shown, because the delivery step already asks for the full address and the date needed. A custom order uses a fixed set of questions (`src/features/orders/custom.ts`).
- **Answers** are saved in English, in the order they were asked, so Studio and the WhatsApp message read the same in every language.
- **Photos.** The browser makes each photo smaller before sending, because hosts refuse requests much above 4 MB. The server never trusts that: it checks and shrinks every photo itself. Customers' photos and the library's uploads share 300 MB. Uploads to the library stop at 250 MB, so that the last 50 MB stay free for customers.
- **Attempts.** At most 6 orders an hour from one visitor. The visitor is counted by a hash of their network address mixed with a secret, never by the address itself.
- **Order ID.** `RLA-` and ten random characters, for example `RLA-7KQ4M-X2PDB`.
- **Receipt.** Its address holds the order ID. For 24 hours it shows what the customer sent; after that only the piece and the status. It is never listed by search engines and never cached. A known choice: on the day a website order came in, whoever has its ID can open the receipt with the name, phone and address. The ID stands large on the order card and in every export, also in those "without names", so neither should leave the studio on that day.
- **A long order.** Some phones cut a very long chat link. Above 1,500 characters the link carries a short message (order ID, piece, name, phone); the full text is in Studio and on the Copy button.

## What the WhatsApp message contains

Order ID, product, price or "To be confirmed", quantity, each question and answer, notes, date needed, customer name, phone, address, number of photos, and a link to the order in Studio.

## Limits of the free WhatsApp method

The site uses a normal `wa.me` chat link, which costs nothing.

- The message reaches the shop only when the customer presses Send in WhatsApp. If they close the page first, no message arrives. The order is still saved, because saving happens before the link is shown.
- A chat link cannot attach photos. The message carries a link to the order in Studio, where the photos are.

So Studio is the complete record, and WhatsApp is the alert. Sending the message with no action from the customer needs the WhatsApp Business API, which is a separate setup from Meta.

## What Studio does with an order

Everything here is on the order's own page or on **Orders**, and nothing of it changes what the customer wrote.

| What | How it works | Code |
|---|---|---|
| List and board | The same orders, 100 on a page or as a board with a column for each step (New, Confirmed, Making, Shipped, and Delivered for 30 days). A card is moved with the mouse, with a finger by its handle, with the keyboard, or with its button "Move to". The search also finds the last four digits of a phone number. What was searched for stands in the address only in a form that nobody else can read, because it is often a name or a phone number | `src/components/studio/orders/list`, `board`; `search.ts` |
| A written reason | Needed to cancel an order, to take a cancelled one up again, to move one back, and to start (or pass over) Making while the customer has not approved everything | `reasonNeeded` in `status.ts` |
| Two people at once | A move, a price, an approval, an assignment and a hold say what the person saw. When somebody else changed it since, nothing happens and the second person is told; for a move also who it was and when. An approval that is recorded already stays as the first person wrote it | `guard.ts` |
| Agreed price | Whole rupees for the **whole** order, all pieces together. The price the website showed, for **one** piece, stays beside it as it was | `agreed.ts` |
| The customer's approval | Design, size, spelling, colours, price and start date: each with the day and the way (WhatsApp, phone, in person), and the start date with the day on which the work begins, if it is known. A new agreed price makes the price open again. An approval can be taken back, with a reason | `agreed.ts` |
| Added by hand (owner) | For an order that came by WhatsApp, by phone, with a visit or from Instagram. Name, phone, how it came, how the customer agreed to their details being kept, and the piece are needed; the rest can wait. The address can be completed later, once. Such an order has no receipt page, and no message is sent. The form carries a one-time id that becomes the id of the order: when no answer came back, "Save the order" can be pressed again, and the order that was saved the first time opens instead of a second one | `manual.ts`, `save.ts`, `/studio/orders/new` |
| Order card | A card for the workshop, A4 or A5, one sheet or more. Name, phone, address, photos and the studio's notes are on it only when ticked; what the customer wrote is printed as it is, also a name in it. The card itself never shows the price | `/studio/orders/<ID>/card` |
| Export (owner) | The list as a file for Excel or Google Sheets, the newest 5,000 orders at most. Without a tick it leaves out names, phones, emails, addresses, answers and notes. Every download is written into the activity log first; without that line there is no file. The activity screen shows exports and deletions on their own | `export.ts`, `src/features/staff/activity.ts` |

Staff see and change only the orders assigned to them, everywhere: list, board, page, card and photos. Adding an order, assigning, the export, a hold and deleting are the owner's.

## How long a customer's data is kept

Nothing is deleted by itself. **Orders, Customers' data** shows the owner what is due, and the owner ticks what goes.

| What | Kept until |
|---|---|
| Reference photos | 90 days after the order was delivered or cancelled. The order stays |
| An inquiry that never became an order (cancelled, and never confirmed) | 90 days after the last contact: the latest of closing, a staff note, and a change of the status, the price, an approval or the address. Setting or lifting a hold, assigning the order and deleting its photos are the studio's own tidying and do not start the time again |
| Any other order | 12 months after it was delivered or cancelled |
| When a customer asks | At once, whatever the date. The day of the request is written down with the deletion; while an open order or a hold stops it, the request belongs in a note with a follow-up date |

- An open order is never deleted. Neither is one **on hold**: the owner sets a hold with a reason on the order's page, for example during a complaint, and lifts it there. Both are looked at once more in the very step that deletes.
- With an order go its name, phone, email, address, answers, notes, photos, approvals and history. What stays is the activity log, which names an order only by its ID. Its receipt then answers "Page not found", and its page in Studio says on which day the data was deleted, why and by whom.
- Studio cannot reach what left it: WhatsApp chats, printed cards, downloaded files. Neon also keeps a short history of the whole database for its own restore, and a copy (branch) keeps what was in it when it was made.
- A hidden review is deleted for good on the Reviews screen, with its photo.

The rules are in `src/features/orders/privacy.ts`. The privacy page has to say the same; while it does not name orders taken by phone and the delivery address, the page on customers' data offers the missing sentences to copy. One of them promises that downloaded lists, printed cards and the WhatsApp chat are deleted by hand: the owner has to do that, because Studio cannot.

## When a date needed changes

The date the customer gave is part of what they sent, so it stays as it was, and an order counts as late by it until it is delivered. A new date that was agreed on the phone goes into a note, with a follow-up date. A field of its own for it can be added when the owner misses it.

## Reviews

A visitor writes a review from a product page (`src/components/site/review-form.tsx`, `src/features/reviews/`). It is saved as "pending" with an optional photo in private storage, and nothing shows until the owner approves it on the Reviews screen in Studio (`src/features/reviews/studio.ts`). Hiding it takes it off the product page again. A product with no approved review shows no heading, stars or count, only the "Write a review" button. At most 6 reviews an hour from one visitor.

## Trying it without the live database

`npm run db:local` starts a throwaway database on this computer that answers the way Neon does (`scripts/local-db.ts`). Run the site with `DATABASE_URL=postgres://local:local@localhost:4444/rla` and every order, photo and review goes there and is gone when it stops. The unit tests use the same stand-in, through Neon's own driver.

## Privacy

- Reference photos go to private storage, never to `public/`. They are shown only inside Studio, after login.
- The receipt's address contains the order ID, so order IDs are random and cannot be guessed, and the receipt hides personal details after 24 hours.

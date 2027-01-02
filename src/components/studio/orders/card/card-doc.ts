import { counted, dateTime, longDate } from "@/components/studio/format";
import type { DrawnPicture } from "@/features/media/address";
import { agreedStart, listItems, openItems } from "@/features/orders/agreed";
import { orderStatusDisplay, receiptOpenUntil } from "@/features/orders/status";
import type { OrderDetail } from "@/features/orders/studio";
import { phoneWords } from "../list/words";

/*
 * What stands on the printed card of an order. The price is never on it: the
 * card lies open in the workshop.
 */

export type CardPicture = DrawnPicture & { alt: string; visualization: boolean };

export type OrderCard = {
  orderCode: string;
  piece: string;
  /** The reference of the piece in the shop, such as DP001. Null for a custom piece. */
  reference: string | null;
  variant: string | null;
  quantity: number;
  /** "Needed by 9 January 2027" */
  needed: string;
  /** "design, size and colours". Empty when there is nothing. */
  approved: string;
  notApproved: string;
  /** "Work starts on 5 January 2027", as the customer approved it. Empty while no day is written down. */
  starts: string;
  answers: { question: string; answer: string }[];
  notes: string;
  /** Added by hand: what stands in the notes was then written by the studio. */
  byHand: boolean;
  /** "As it stood on 2 January 2027, 2:05 pm. Status then: Confirmed." */
  stood: string;
  picture: CardPicture | null;
  /** What the studio wrote down since, newest first. Shown only after the tick for it. */
  studioNotes: { body: string; by: string }[];
  /** Shown only after the tick for it. */
  customer: { name: string; phone: string; address: string[] };
  /** What to know of the order ID on a card without the customer's details: on the first day it opens the receipt. Empty after that. */
  receipt: string;
  /** The database ids of the reference photos. They are fetched only after the tick for them. */
  photos: string[];
};

/**
 * What the screen says before a print without the studio's notes. What the
 * customer sent is never edited, so a colour or an address that was changed on
 * the phone stands in a note, and the sheet would show only the old one.
 */
export const notesLeftOut = (count: number): string =>
  `This order has ${counted(count, "note", "notes")} of the studio. What changed after the order came in stands only there, and is not on the card.`;

const momentFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" });
/** "2 January 2027, 2:05 pm", in Indian time. */
const longMoment = (moment: Date): string => momentFormat.format(moment).replace(" at ", ", ");

/** The card of an order. It says when it was read: a paper in the workshop may be older than the last change. */
export function orderCardOf(order: OrderDetail, picture: CardPicture | undefined, now: Date): OrderCard {
  const open = openItems(order.approvals);
  const start = agreedStart(order.approvals);
  const openUntil = receiptOpenUntil(order, now);
  return {
    orderCode: order.orderCode,
    piece: order.productName,
    reference: order.productId,
    variant: order.variantName,
    quantity: order.quantity,
    needed: order.neededBy ? `Needed by ${longDate(order.neededBy)}` : "No date given",
    approved: listItems(order.approvals.filter((line) => line.approved).map((line) => line.item)),
    notApproved: listItems(open),
    starts: start ? `Work starts on ${longDate(start)}` : "",
    answers: order.answers,
    notes: order.notes,
    byHand: order.source === "manual",
    stood: `As it stood on ${longMoment(now)}. Status then: ${orderStatusDisplay[order.status].label}.`,
    picture: picture ?? null,
    studioNotes: order.staffNotes.map(({ body, by, createdAt }) => ({ body, by: `${by ?? "Someone"}, ${dateTime(createdAt)}` })),
    customer: { name: order.customerName, phone: phoneWords(order.phone), address: order.addressLines },
    receipt: openUntil ? `Until ${dateTime(openUntil)} the order ID on this card opens the customer's receipt on the website, with name, phone and address. Keep the card in the studio until then.` : "",
    photos: order.photos.map(({ id }) => id),
  };
}

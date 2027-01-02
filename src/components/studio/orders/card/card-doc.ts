import { longDate } from "@/components/studio/format";
import type { DrawnPicture } from "@/features/media/address";
import { listItems, openItems } from "@/features/orders/agreed";
import { orderStatusDisplay } from "@/features/orders/status";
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
  answers: { question: string; answer: string }[];
  notes: string;
  /** Added by hand: what stands in the notes was then written by the studio. */
  byHand: boolean;
  /** "As it stood on 2 January 2027, 2:05 pm. Status then: Confirmed." */
  stood: string;
  picture: CardPicture | null;
  /** Shown only after the tick for it. */
  customer: { name: string; phone: string; address: string[] };
  /** The database ids of the reference photos. They are fetched only after the tick for them. */
  photos: string[];
};

const momentFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" });
/** "2 January 2027, 2:05 pm", in Indian time. */
const longMoment = (moment: Date): string => momentFormat.format(moment).replace(" at ", ", ");

/** The card of an order. It says when it was read: a paper in the workshop may be older than the last change. */
export function orderCardOf(order: OrderDetail, picture: CardPicture | undefined, now: Date): OrderCard {
  const open = openItems(order.approvals);
  return {
    orderCode: order.orderCode,
    piece: order.productName,
    reference: order.productId,
    variant: order.variantName,
    quantity: order.quantity,
    needed: order.neededBy ? `Needed by ${longDate(order.neededBy)}` : "No date given",
    approved: listItems(order.approvals.filter((line) => line.approved).map((line) => line.item)),
    notApproved: listItems(open),
    answers: order.answers,
    notes: order.notes,
    byHand: order.source === "manual",
    stood: `As it stood on ${longMoment(now)}. Status then: ${orderStatusDisplay[order.status].label}.`,
    picture: picture ?? null,
    customer: { name: order.customerName, phone: phoneWords(order.phone), address: order.addressLines },
    photos: order.photos.map(({ id }) => id),
  };
}

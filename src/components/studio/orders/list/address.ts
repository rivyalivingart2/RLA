import { orderStatuses, type OrderStatus } from "@/db/schema";

/**
 * What the address of the order list holds. The board keeps the status too, so
 * that it is there again when the person goes back to the list. `search` is
 * what was typed and never stands in the address itself: it is often a name or
 * a phone number. `sealed` stands there for it (features/orders/search.ts).
 */
export type OrderView = { view: "list" | "board"; search: string; sealed: string; status: OrderStatus | "open" | ""; page: number };

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined): string => (typeof value === "string" ? value : "");

/** Reads the address. `open` reads a sealed search. What is not known counts as not said. */
export function readOrderView(query: Query, open: (sealed: string) => string): OrderView {
  const status = one(query.status);
  const search = one(query.q) && open(one(query.q));
  return {
    view: one(query.view) === "board" ? "board" : "list",
    search,
    sealed: search && one(query.q),
    status: status === "open" || orderStatuses.includes(status as OrderStatus) ? (status as OrderStatus | "open") : "",
    page: /^\d{1,6}$/.test(one(query.page)) ? Math.max(1, Number(query.page)) : 1,
  };
}

/** The address of the list or the board with this search, status and page. Only what differs from the plain list is written down. */
export function ordersHref({ view = "list", sealed = "", status = "", page = 1 }: Partial<Omit<OrderView, "search">> = {}): string {
  const query = new URLSearchParams();
  if (view === "board") query.set("view", view);
  if (sealed) query.set("q", sealed);
  if (status) query.set("status", status);
  if (view === "list" && page > 1) query.set("page", String(page));
  return `/studio/orders${query.size > 0 ? `?${query}` : ""}`;
}

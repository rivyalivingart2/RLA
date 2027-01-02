/** Which page of a long list is shown: the one that was asked for, or the nearest that is there. `skip` is how many rows come before it. Nothing here needs the server. */
export function pageOf(total: number, asked: number, perPage: number): { page: number; pages: number; skip: number } {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(Math.max(1, Math.trunc(asked) || 1), pages);
  return { page, pages, skip: (page - 1) * perPage };
}

/** The page an address asks for (`?page=3`). Anything that is no number is the first. */
export const askedPage = (value: string | string[] | undefined): number => (typeof value === "string" && /^\d{1,6}$/.test(value) ? Math.max(1, Number(value)) : 1);

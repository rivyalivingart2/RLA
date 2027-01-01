/** Facts about the business that many pages need. */
export const siteConfig = {
  name: "Rivya Living Art",
  /** Public address of the site, no trailing slash. */
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  /**
   * False until launch. While false, search engines are told to stay away
   * from every page, and the style guide is visible.
   */
  indexable: process.env.SITE_INDEXABLE === "true",
} as const;

/**
 * Links shown in the public site's header and footer. `key` names the label in
 * the dictionaries. A link with a `page` is shown only while that page (its
 * address in the `pages` table) may be seen by visitors, and one with a `list`
 * only while there is something in it: `openNav` says which those are. `bar`
 * is false for one that stands in the phone menu and the footer only, because
 * the bar at the top has no room for it on a small computer.
 */
export const siteNav = [
  { path: "/shop", key: "shop", page: null, list: null, bar: true },
  { path: "/creations", key: "creations", page: null, list: "creations", bar: true },
  { path: "/about", key: "about", page: "about", list: null, bar: true },
  { path: "/journal", key: "journal", page: null, list: "journal", bar: true },
  { path: "/testimonials", key: "testimonials", page: null, list: "testimonials", bar: false },
  { path: "/faq", key: "faq", page: null, list: "faq", bar: true },
  { path: "/saved", key: "saved", page: null, list: null, bar: true },
  { path: "/contact", key: "contact", page: null, list: null, bar: true },
] as const;

/** The links of `siteNav` that lead to something: `pages` are the pages visitors may read, the others how many articles and questions there are, and whether there is a creation and a testimonial. */
export const openNav = ({ pages, ...lists }: { pages: ReadonlySet<string>; journal: number; faq: number; creations: boolean; testimonials: boolean }) =>
  siteNav.filter(({ page, list }) => (!page || pages.has(page)) && (!list || Boolean(lists[list])));

/** Smaller links in the footer, before the policies. */
export const footerNav = [
  { path: "/process", key: "process", page: "process" },
  { path: "/materials-care", key: "materialsCare", page: "materials-care" },
] as const;

/** Links shown in the Studio sidebar. */
export const studioNav = [
  { href: "/studio", label: "Dashboard", ownerOnly: false },
  { href: "/studio/orders", label: "Orders", ownerOnly: false },
  { href: "/studio/reviews", label: "Reviews", ownerOnly: true },
  { href: "/studio/pages", label: "Content", ownerOnly: false },
  { href: "/studio/products", label: "Products", ownerOnly: false },
  { href: "/studio/creations", label: "Creations", ownerOnly: false },
  { href: "/studio/testimonials", label: "Testimonials", ownerOnly: false },
  { href: "/studio/instagram", label: "Instagram", ownerOnly: false },
  { href: "/studio/media", label: "Photos and videos", ownerOnly: false },
  { href: "/studio/staff", label: "Staff", ownerOnly: true },
  { href: "/studio/settings", label: "Settings", ownerOnly: true },
  { href: "/studio/activity", label: "Activity", ownerOnly: true },
] as const;

/**
 * The entry of the Studio menu a page belongs to, by its address: a product's
 * editor belongs to Products. The dashboard's address is the start of every
 * other one, so it counts only when it is the whole address.
 */
export const studioPart = <Entry extends { href: string }>(pathname: string, entries: readonly Entry[]): Entry | undefined =>
  entries.find(({ href }) => pathname === href || (href !== "/studio" && pathname.startsWith(`${href}/`)));

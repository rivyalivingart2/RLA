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
 * address in the `pages` table) may be seen by visitors.
 */
export const siteNav = [
  { path: "/shop", key: "shop", page: null },
  { path: "/about", key: "about", page: "about" },
  { path: "/journal", key: "journal", page: null },
  { path: "/faq", key: "faq", page: null },
  { path: "/saved", key: "saved", page: null },
  { path: "/contact", key: "contact", page: null },
] as const;

/** Smaller links in the footer, before the policies. */
export const footerNav = [
  { path: "/process", key: "process", page: "process" },
  { path: "/materials-care", key: "materialsCare", page: "materials-care" },
] as const;

/** Links shown in the Studio sidebar. */
export const studioNav = [
  { href: "/studio", label: "Dashboard" },
  { href: "/studio/orders", label: "Orders" },
  { href: "/studio/products", label: "Products" },
  { href: "/studio/media", label: "Photos and videos" },
  { href: "/studio/pages", label: "Pages" },
  { href: "/studio/staff", label: "Staff" },
  { href: "/studio/settings", label: "Settings" },
] as const;

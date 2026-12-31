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

/** Links shown in the public site's header and footer. `key` names the label in the dictionaries. */
export const siteNav = [
  { path: "/shop", key: "shop" },
  { path: "/journal", key: "journal" },
  { path: "/faq", key: "faq" },
  { path: "/saved", key: "saved" },
  { path: "/contact", key: "contact" },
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

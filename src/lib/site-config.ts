/** Facts about the business that many pages need. */
export const siteConfig = {
  name: "Rivya Living Art",
  tagline: "Interiors that reflect you",
  slogan: "Designing Spaces, Enhancing Lives.",
  description:
    "Resin tables, wall art and keepsakes by Rivya Living Art, each one made to order to your room, colours and story.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;

/** Links shown in the public site header. */
export const siteNav = [
  { href: "/products", label: "Creations" },
  { href: "/gallery", label: "Gallery" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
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

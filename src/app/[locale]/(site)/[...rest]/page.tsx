import { notFound } from "next/navigation";

/**
 * Catches every public address that no other page matches, so the visitor
 * gets the site's own "Page not found" page, with the header and footer.
 */
export default function UnknownPage() {
  notFound();
}

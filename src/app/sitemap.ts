import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";

/** Public pages only. Product pages are added here once products come from the database. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/products", "/gallery", "/about", "/contact"].map((path) => ({
    url: `${siteConfig.url}${path}`,
  }));
}

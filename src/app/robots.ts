import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";

/**
 * Before launch every page is closed to search engines. After the owner sets
 * SITE_INDEXABLE=true, only the public pages are open: never Studio, order
 * forms, receipts, saved pieces or the style guide.
 */
export default function robots(): MetadataRoute.Robots {
  if (!siteConfig.indexable) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/studio", "/api", "/*/order", "/*/order/", "/*/custom-order", "/*/saved", "/*/style-guide"],
      },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}

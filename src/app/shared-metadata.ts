import type { Metadata, Viewport } from "next";
import { siteConfig } from "@/lib/site-config";

/** Metadata shared by the public site and Studio: address, icons, and the search-engine lock. */
export const sharedMetadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  icons: {
    icon: [
      { url: "/brand/favicon.ico" },
      { url: "/brand/rivyalivingart-icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/rivyalivingart-icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/brand/apple-touch-icon.png",
  },
  // Nothing is listed on Google until the owner sets SITE_INDEXABLE=true at launch.
  robots: siteConfig.indexable ? undefined : { index: false, follow: false },
};

/** The browser's toolbar takes the page background colour (Obsidian Black). */
export const sharedViewport: Viewport = { themeColor: "#050908" };

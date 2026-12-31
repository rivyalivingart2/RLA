import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/lib/site-config";
import { siteFonts } from "./fonts";
import "./globals.css";

export const metadata: Metadata = { title: `Page not found | ${siteConfig.name}`, robots: { index: false } };

/**
 * The 404 page for addresses outside the public site and Studio, where no
 * language is known. Pages inside the site use [locale]/(site)/not-found.tsx.
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" className={`${siteFonts} h-full`}>
      <body className="canvas flex min-h-full flex-col justify-center">
        <main className="wrap wrap-text py-(--section-space)">
          <p className="font-serif text-2xl">{siteConfig.name}</p>
          <h1 className="mt-6">Page not found</h1>
          <p className="type-lead mt-4 text-muted">The page may have moved, or the address may be mistyped.</p>
          {/* The proxy sends "/" on to the visitor's language. */}
          <Link href="/" className={`${buttonVariants()} mt-8`}>
            Go to the home page
          </Link>
        </main>
      </body>
    </html>
  );
}

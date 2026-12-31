import type { Metadata } from "next";
import { studioFonts } from "../fonts";
import "../globals.css";
import { sharedMetadata, sharedViewport } from "../shared-metadata";

/** Studio is private: keep it out of search engines, always. */
export const metadata: Metadata = {
  ...sharedMetadata,
  title: { default: "Studio", template: "%s | Studio" },
  robots: { index: false, follow: false },
};

export const viewport = sharedViewport;

/** Outer frame of Studio. English only, set in Geist. */
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${studioFonts} h-full`}>
      <body className="type-studio-body flex min-h-full flex-col">{children}</body>
    </html>
  );
}

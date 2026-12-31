import localFont from "next/font/local";

/**
 * The brand typefaces, served from src/fonts (all open source; licences are beside the files).
 * Bodoni Moda for headings, Cormorant Garamond italic for the golden accent words,
 * Manrope for body text, navigation, buttons and labels, Geist for Studio.
 */
export const display = localFont({
  src: "../fonts/bodoni-moda-latin-wght-normal.woff2",
  weight: "400 900",
  variable: "--font-display",
  display: "swap",
});

export const accent = localFont({
  src: "../fonts/cormorant-garamond-latin-wght-italic.woff2",
  weight: "300 700",
  style: "italic",
  variable: "--font-accent-italic",
  display: "swap",
});

export const body = localFont({
  src: "../fonts/manrope-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-body",
  display: "swap",
});

export const studio = localFont({
  src: "../fonts/geist-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-geist",
  display: "swap",
  preload: false, // only Studio and the style guide use it
});

/** Class names that make the public site's fonts available. */
export const siteFonts = `${display.variable} ${accent.variable} ${body.variable}`;
/** Studio adds Geist. */
export const studioFonts = `${siteFonts} ${studio.variable}`;

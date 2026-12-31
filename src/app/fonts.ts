import localFont from "next/font/local";

/**
 * The two typefaces of the brand guide, served from src/fonts
 * (both are open source; their licences are beside the files).
 * Playfair Display for headings, Montserrat for everything else.
 */
export const display = localFont({
  src: [
    { path: "../fonts/playfair-display-latin-wght-normal.woff2", weight: "400 900", style: "normal" },
    { path: "../fonts/playfair-display-latin-wght-italic.woff2", weight: "400 900", style: "italic" },
  ],
  variable: "--font-display",
  display: "swap",
});

export const body = localFont({
  src: "../fonts/montserrat-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-body",
  display: "swap",
});

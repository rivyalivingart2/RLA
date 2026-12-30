import localFont from "next/font/local";

/** The three typefaces of the Rivya brand, served from public/fonts (open-source licences are beside them). */
export const display = localFont({
  src: [
    { path: "../../public/fonts/instrument-serif-normal-400.ttf", weight: "400", style: "normal" },
    { path: "../../public/fonts/instrument-serif-italic-400.ttf", weight: "400", style: "italic" },
  ],
  variable: "--font-display",
  display: "swap",
});

export const body = localFont({
  src: [
    { path: "../../public/fonts/inter-normal-400.ttf", weight: "400" },
    { path: "../../public/fonts/inter-normal-500.ttf", weight: "500" },
    { path: "../../public/fonts/inter-normal-600.ttf", weight: "600" },
  ],
  variable: "--font-body",
  display: "swap",
});

export const mono = localFont({
  src: "../../public/fonts/jetbrains-mono-normal-400.ttf",
  variable: "--font-mono",
  display: "swap",
});

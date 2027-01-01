import type { HomeSection } from "@/features/home/sections";
import type { Product } from "@/features/products/types";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** What every section of the home page is given: its words and pictures (src/features/home/sections.ts), and the page's language. */
export type HomeSectionProps = {
  section: HomeSection;
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
};

/** The words of a section's heading: the plain ones, then the golden ones where there are any. */
export function HeadingWords({ texts }: { texts: Record<string, string> }) {
  return (
    <>
      {texts.heading}
      {texts.accent ? (
        <>
          {" "}
          <span className="accent-words">{texts.accent}</span>
        </>
      ) : null}
    </>
  );
}

/** The name of a piece under its picture. A design visualization says so; a photograph of a finished piece does not. */
export const pieceCaption = (piece: Product, t: Dictionary) => (piece.images[0]?.visualization ? `${piece.name}. ${t.common.visualization}.` : piece.name);

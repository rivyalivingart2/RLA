import { Fragment, type ReactNode } from "react";
import type { PostSummary } from "@/features/content/queries";
import type { HomeSection } from "@/features/home/sections";
import { homePicks } from "@/features/products/home";
import type { Product } from "@/features/products/types";
import { Arrivals } from "./arrivals";
import { Collections } from "./collections";
import { CustomCall } from "./custom-call";
import { Each } from "./each";
import { FromTheJournal } from "./from-the-journal";
import { Hero } from "./hero";
import type { HomeSectionProps } from "./section";
import { Steps } from "./steps";

type HomeViewProps = Omit<HomeSectionProps, "section"> & {
  /** The sections to draw, in their order, with their words and pictures. */
  sections: HomeSection[];
  /** The whole catalogue, from which the pieces on the page are picked. */
  products: Product[];
  /** What the owner wrote about a collection in Studio, by its slug. */
  described: Record<string, string>;
  /** The designs published lately, the newest first. Without any the section is left out. */
  arrivals: Product[];
  /** The latest published articles, the newest first. Without any the section is left out. */
  posts: PostSummary[];
  /** Drawn above a section: the preview says there what visitors do not see. */
  above?: (section: HomeSection) => ReactNode;
  /** Drawn in the place of a section that has no pieces or articles to show yet: the preview shows its words there. Left out, the page leaves the section out. */
  waiting?: (section: HomeSection) => ReactNode;
};

/**
 * The home page: its sections, one under the other. Everything it shows comes
 * in as props, so the public page and the Studio preview draw the page with
 * the same component and cannot drift apart.
 */
export function HomeView({ sections, products, described, arrivals, posts, above, waiting, ...page }: HomeViewProps) {
  // What stands in New arrivals is not picked for another place on the page, as long as there is something else.
  const lately = arrivals.length > 1 && sections.some((section) => section.key === "arrivals") ? arrivals : [];
  const { hero, collections, row, closing } = homePicks(products, lately);

  const draw = (section: HomeSection): ReactNode => {
    const props = { section, ...page };
    switch (section.key) {
      case "hero":
        return <Hero {...props} piece={hero} />;
      case "collections":
        return <Collections {...props} collections={collections} described={described} />;
      case "arrivals":
        return lately.length > 0 ? <Arrivals {...props} pieces={lately} /> : waiting?.(section);
      case "each":
        return <Each {...props} pieces={row} total={products.length} />;
      case "steps":
        return <Steps {...props} />;
      case "custom":
        return <CustomCall {...props} piece={closing} />;
      case "journal":
        return posts.length > 0 ? <FromTheJournal {...props} posts={posts} /> : waiting?.(section);
      // The others come with a later batch (`ready` in src/features/home/sections.ts).
      default:
        return null;
    }
  };

  return sections.map((section) => (
    <Fragment key={section.key}>
      {above?.(section)}
      {draw(section)}
    </Fragment>
  ));
}

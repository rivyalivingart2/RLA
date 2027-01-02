import { Fragment, type ReactNode } from "react";
import type { PostSummary } from "@/features/content/queries";
import { homeCreations, type CreationSummary } from "@/features/creations/types";
import { onHomePage } from "@/features/home/on-home-page";
import { eachTexts, type HomeSection, type HomeSectionKey } from "@/features/home/sections";
import type { InstagramPost } from "@/features/instagram/rules";
import { homePicks } from "@/features/products/home";
import type { Product } from "@/features/products/types";
import type { Testimonial } from "@/features/testimonials/types";
import { Arrivals } from "./arrivals";
import { Collections } from "./collections";
import { Creations } from "./creations";
import { CustomCall } from "./custom-call";
import { Each } from "./each";
import { FromTheJournal } from "./from-the-journal";
import { Hero } from "./hero";
import { Instagram } from "./instagram";
import type { HomeSectionProps } from "./section";
import { Steps } from "./steps";
import { Testimonials } from "./testimonials";

type HomeViewProps = Omit<HomeSectionProps, "section"> & {
  /** The sections to draw, in their order, with their words and pictures. The preview draws those that visitors do not see as well, with `visible: false`. */
  sections: (HomeSection & { visible?: boolean })[];
  /** The whole catalogue, from which the pieces on the page are picked. */
  products: Product[];
  /** What the owner wrote about a collection in Studio, by its slug. */
  described: Record<string, string>;
  /** The designs published lately, the newest first. Without any the section is left out. */
  arrivals: Product[];
  /** The latest published articles, the newest first. Without any the section is left out. */
  posts: PostSummary[];
  /** The published creations, in the order of the website. Without any the section is left out, and so are the next two. */
  creations?: CreationSummary[];
  /** The published testimonials, in the owner's order. */
  testimonials?: Testimonial[];
  /** The Instagram posts that are shown, in their order, and the address of the studio's own page there. */
  instagram?: { posts: InstagramPost[]; page?: string };
  /** Drawn above a section: the preview says there what visitors do not see. */
  above?: (section: HomeSection) => ReactNode;
  /** Drawn in the place of a section that has nothing to show yet: the preview shows its words there. Left out, the page leaves the section out. */
  waiting?: (section: HomeSection) => ReactNode;
};

/**
 * The home page: its sections, one under the other. Everything it shows comes
 * in as props, so the public page and the Studio preview draw the page with
 * the same component and cannot drift apart.
 */
export function HomeView({ sections, products, described, arrivals, posts, creations = [], testimonials = [], instagram, above, waiting, ...page }: HomeViewProps) {
  // A hidden section changes nothing in the others: the preview shows them as visitors see them.
  const seen = (key: HomeSectionKey) => sections.find((section) => section.key === key && section.visible !== false);
  const lately = arrivals.length > 1 ? arrivals : [];
  // What stands in New arrivals is not picked for another place on the page, as long as there is something else.
  const { hero, collections, row, closing } = homePicks(products, seen("arrivals") ? lately : []);

  const slogan = creations.length > 0 ? seen("creations")?.texts : undefined;

  const draw = (section: HomeSection): ReactNode => {
    const props = { section, ...page };
    switch (section.key) {
      case "hero":
        return <Hero {...props} piece={hero} />;
      case "creations":
        return creations.length > 0 ? <Creations {...props} pieces={homeCreations(creations, onHomePage.creations)} /> : waiting?.(section);
      case "collections":
        return <Collections {...props} collections={collections} described={described} />;
      case "arrivals":
        return lately.length > 0 ? <Arrivals {...props} pieces={lately} /> : waiting?.(section);
      case "each":
        return <Each {...props} section={{ ...section, texts: eachTexts(section.texts, slogan, page.t) }} pieces={row} total={products.length} />;
      case "steps":
        return <Steps {...props} />;
      case "custom":
        return <CustomCall {...props} piece={closing} />;
      case "testimonials":
        return testimonials.length > 0 ? <Testimonials {...props} testimonials={testimonials} /> : waiting?.(section);
      case "instagram":
        return instagram && instagram.posts.length > 0 ? <Instagram {...props} posts={instagram.posts.slice(0, onHomePage.instagram)} page={instagram.page} /> : waiting?.(section);
      case "journal":
        return posts.length > 0 ? <FromTheJournal {...props} posts={posts} /> : waiting?.(section);
    }
  };

  return sections.map((section) => (
    <Fragment key={section.key}>
      {above?.(section)}
      {draw(section)}
    </Fragment>
  ));
}

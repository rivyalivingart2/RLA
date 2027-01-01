import { HomeView } from "@/components/site/home/home-view";
import { getLatestPosts } from "@/features/content/queries";
import { getCreations } from "@/features/creations/queries";
import { getHomeSections, getNewArrivals } from "@/features/home/queries";
import { getInstagramPosts } from "@/features/instagram/queries";
import { getCollectionDescriptions, getProducts } from "@/features/products/queries";
import { getContactDetails } from "@/features/settings/queries";
import { getTestimonials } from "@/features/testimonials/queries";
import { getText } from "@/i18n/server";

/** The home page. Its sections, their order and their words are changed in Studio under Content, Home page. */
export default async function HomePage() {
  const { locale, t, href } = await getText();
  const [sections, products, described, arrivals, posts, creations, testimonials, instagramPosts, contact] = await Promise.all([
    getHomeSections(locale),
    getProducts(locale),
    getCollectionDescriptions(locale),
    getNewArrivals(locale),
    getLatestPosts(),
    getCreations(locale),
    getTestimonials(locale),
    getInstagramPosts(),
    getContactDetails(),
  ]);
  return (
    <HomeView
      sections={sections}
      products={products}
      described={described}
      arrivals={arrivals}
      posts={posts}
      creations={creations}
      testimonials={testimonials}
      instagram={{ posts: instagramPosts, page: contact.instagram }}
      locale={locale}
      t={t}
      href={href}
    />
  );
}

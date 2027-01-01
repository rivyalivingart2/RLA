import { HomeView } from "@/components/site/home/home-view";
import { getLatestPosts } from "@/features/content/queries";
import { getHomeSections, getNewArrivals } from "@/features/home/queries";
import { getCollectionDescriptions, getProducts } from "@/features/products/queries";
import { getText } from "@/i18n/server";

/** The home page. Its sections, their order and their words are changed in Studio under Content, Home page. */
export default async function HomePage() {
  const { locale, t, href } = await getText();
  const [sections, products, described, arrivals, posts] = await Promise.all([
    getHomeSections(locale),
    getProducts(locale),
    getCollectionDescriptions(locale),
    getNewArrivals(locale),
    getLatestPosts(),
  ]);
  return <HomeView sections={sections} products={products} described={described} arrivals={arrivals} posts={posts} locale={locale} t={t} href={href} />;
}

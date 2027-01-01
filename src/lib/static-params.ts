/**
 * The addresses of a page with a changing address part that are prepared when
 * the site is built, for `generateStaticParams`. Next.js refuses an empty list
 * (node_modules/next/dist/docs/messages/empty-generate-static-params.md), so
 * while there is nothing one address stands in it that can never exist. Its
 * page is then "Page not found", and no link leads there. What is published
 * later is prepared at its first visit.
 */
const nowhere = "__placeholder__";

export const slugParams = (slugs: string[]): { slug: string }[] => (slugs.length > 0 ? slugs : [nowhere]).map((slug) => ({ slug }));

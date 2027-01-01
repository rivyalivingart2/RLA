import type { LocalizedText } from "@/db/schema";
import type { TaxonomyCategory, TaxonomyCollection } from "@/features/products/taxonomy";
import { cn } from "@/lib/utils";
import { categoryAddress, CollectionHeading, languageColumns, languages, listHeadingClasses, sectionClasses, ShownLabel } from "./taxonomy-parts";

type Language = (typeof languages)[number]["key"];

/** A category's facts side by side, where the screen is wide enough for a row to be one line. The column names above the rows use the same columns. */
const wideColumns = "xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_11rem_5rem_minmax(0,1.7fr)]";

/** The name of a fact inside a row. On a wide screen the column names above the rows say it, so there it is left to screen readers. */
const rowLabel = "text-muted xl:sr-only";

/** A text in one language, or a quiet word where that language was left empty and visitors see the English. */
function Translation({ text, language }: { text: LocalizedText; language: Language }) {
  const value = text[language];
  return value ? <span lang={language}>{value}</span> : <span className="text-muted">Not translated</span>;
}

/**
 * What staff see: the collections and their categories as they are set now,
 * as plain text. Only the owner changes them, so there is nothing to press.
 */
export function TaxonomyReadOnly({ collections }: { collections: TaxonomyCollection[] }) {
  return (
    <div className="mt-6 max-w-(--container-wide)">
      {collections.map((collection) => {
        const heading = `collection-${collection.id}`;
        return (
          <section key={collection.id} aria-labelledby={heading} className={sectionClasses}>
            <CollectionHeading collection={collection} headingId={heading} />
            <dl className={cn("mt-4 grid gap-x-3 gap-y-3", languageColumns)}>
              {languages.map(({ key, label }) => (
                <div key={key}>
                  <dt className="text-(length:--text-small) text-muted">Name in {label}</dt>
                  <dd>
                    <Translation text={collection.name} language={key} />
                  </dd>
                </div>
              ))}
              {collection.description ? (
                languages.map(({ key, label }) => (
                  <div key={key}>
                    <dt className="text-(length:--text-small) text-muted">Description in {label}</dt>
                    <dd className="whitespace-pre-line">
                      <Translation text={collection.description ?? { en: "" }} language={key} />
                    </dd>
                  </div>
                ))
              ) : (
                <div className="col-span-full">
                  <dt className="text-(length:--text-small) text-muted">Description</dt>
                  <dd className="text-muted">None written yet</dd>
                </div>
              )}
            </dl>

            <h3 className={listHeadingClasses}>
              Categories<span className="sr-only"> in {collection.name.en}</span>
            </h3>
            {collection.visible ? null : <p className="type-caption mt-1">This collection is hidden, so none of its categories or products show on the website.</p>}
            {collection.categories.length === 0 ? (
              <p className="mt-2 text-muted">No categories yet.</p>
            ) : (
              <div className="mt-3">
                <div aria-hidden="true" className={cn("hidden gap-x-3 border-b border-line-strong pb-2 text-(length:--text-small) font-semibold text-muted xl:grid", wideColumns)}>
                  <span>Name in English</span>
                  <span>Name in Hindi</span>
                  <span>Name in Gujarati</span>
                  <span>Website</span>
                  <span>Products</span>
                  <span>Address</span>
                </div>
                <ul className="border-t border-line xl:border-t-0">
                  {collection.categories.map((category) => (
                    <CategoryFacts key={category.id} category={category} />
                  ))}
                </ul>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** One category as a row of plain text: its names, whether it is shown, how many products it holds and its address. */
function CategoryFacts({ category }: { category: TaxonomyCategory }) {
  return (
    <li className={cn("grid grid-cols-2 gap-x-3 gap-y-1 border-b border-line py-3 xl:items-center", languageColumns, wideColumns)}>
      <span className="col-span-2 font-medium md:col-span-1">
        <span className="sr-only">Name in English: </span>
        {category.name.en}
      </span>
      {languages.slice(1).map(({ key, label }) => (
        <span key={key}>
          <span className={rowLabel}>{label}: </span>
          <Translation text={category.name} language={key} />
        </span>
      ))}
      <span>
        <ShownLabel visible={category.visible} />
      </span>
      <span>
        {category.productCount.toLocaleString("en-IN")}
        <span className="xl:sr-only"> {category.productCount === 1 ? "product" : "products"}</span>
      </span>
      <span className="col-span-2 wrap-anywhere text-(length:--text-small) md:col-span-3 xl:col-span-1">
        <span className={rowLabel}>Address: </span>
        {categoryAddress(category.slug)}
      </span>
    </li>
  );
}

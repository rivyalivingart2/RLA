import type { ReactNode } from "react";
import { counted } from "@/components/studio/format";
import { StatusLabel } from "@/components/ui/notice";
import type { TaxonomyCollection } from "@/features/products/taxonomy";

/*
 * Small things the Collections and categories screen uses in both of its
 * forms: the one the owner edits and the one staff only read.
 */

/** The website's three languages, English first. `field` ends the name of a form field, as in `nameEn`. */
export const languages = [
  { key: "en", field: "En", label: "English" },
  { key: "hi", field: "Hi", label: "Hindi" },
  { key: "gu", field: "Gu", label: "Gujarati" },
] as const;

/** Where visitors find a collection or a category, without the language part of the address. */
export const collectionAddress = (slug: string) => `/shop/collection/${slug}`;
export const categoryAddress = (slug: string) => `/shop?category=${slug}`;

/** How many products a collection holds, over all its categories. */
export const productsIn = (collection: TaxonomyCollection) => collection.categories.reduce((total, category) => total + category.productCount, 0);

/** Three columns from tablet width up, one for each language, the English one a little wider. */
export const languageColumns = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]";

/**
 * A collection's part of the page, with a thin line above it. Every one is
 * spaced the same, the first included: Move up and Move down keep the pressed
 * button where it is on the screen, and that only works if nothing changes
 * size when two collections change places.
 */
export const sectionClasses = "border-t border-line-strong pb-8 pt-6";

/** A text field as tall as a comfortable press, a little tighter than the fields of the public forms, so a row stays low. */
export const compactInput = "min-h-11 px-3 py-2";
/** The same for a list to choose from, which keeps its room for the arrow. */
export const compactSelect = "min-h-11 py-2 pl-3";

/** Whether visitors can see a collection or a category: a dot and the words, never colour alone. */
export function ShownLabel({ visible }: { visible: boolean }) {
  return <StatusLabel tone={visible ? "success" : "neutral"}>{visible ? "Shown on the website" : "Hidden"}</StatusLabel>;
}

type CollectionHeadingProps = {
  collection: TaxonomyCollection;
  /** The id of the heading, so the section can be named by it. */
  headingId: string;
  /** Buttons at the far end of the heading: the owner's Move up and Move down. */
  actions?: ReactNode;
  /** A line under the heading, such as what the last move did. */
  children?: ReactNode;
};

/** The top of a collection's part of the page: its name, whether it is shown, how much it holds and where visitors find it. */
export function CollectionHeading({ collection, headingId, actions, children }: CollectionHeadingProps) {
  return (
    <header>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id={headingId} className="type-studio-heading">
            {collection.name.en}
          </h2>
          <ShownLabel visible={collection.visible} />
        </div>
        {actions}
      </div>
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-(length:--text-small) text-muted">
        <span>
          {counted(collection.categories.length, "category", "categories")}, {counted(productsIn(collection), "product", "products")}
        </span>
        <span className="wrap-anywhere">Address: {collectionAddress(collection.slug)}</span>
      </p>
      {children}
    </header>
  );
}

/** The small heading above a collection's categories. Plain Studio text, where a heading would otherwise be set in the serif face. */
export const listHeadingClasses = "type-studio-body mt-5 font-semibold tracking-normal";

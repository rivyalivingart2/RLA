"use client";

import Link from "next/link";
import { Checkbox } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import type { LocalizedText } from "@/db/schema";
import { docLimits } from "@/features/products/doc";
import type { EditorCollection, EditorDoc } from "./editor-doc";
import { Hint, NumberField, Section } from "./editor-parts";
import { TextField, Translations } from "./localized-field";

type PartProps = {
  /** The id of the part's heading, which the "On this page" list jumps to. */
  id: string;
  doc: EditorDoc;
  /** Changes some of the document's values. */
  set: (patch: Partial<EditorDoc>) => void;
  /** The problems to point out at their fields, in the words of the checklist. */
  shown: string[];
};

/** The texts of a product that visitors read, each in three languages. */
const texts = [
  { key: "name", label: "Name", problem: "Write the English name, at least 2 characters.", max: docLimits.name },
  { key: "subtitle", label: "Subtitle", problem: "Write the English subtitle.", max: docLimits.subtitle, hint: "A short line shown under the name, on the product's page and in the shop." },
  { key: "story", label: "Story", problem: "Write the English story.", max: docLimits.story, rows: 7, hint: "What the piece is and how it is made, in a few sentences." },
  { key: "material", label: "Material", problem: "Write the material in English.", max: docLimits.material },
  { key: "dimensions", label: "Size", problem: "Write the size in English.", max: docLimits.dimensions, hint: "In your own words, with the unit." },
] as const;

/** The change of one of those texts, as a change of the document. */
const textPatch = (key: (typeof texts)[number]["key"], text: LocalizedText) => ({ [key]: text }) as Partial<EditorDoc>;

/** The first part: name, subtitle, story, material and size. English first, the translations in a part that opens. */
export function DetailsSection({ id, doc, set, shown }: PartProps) {
  return (
    <Section id={id} title="Details" note="What visitors read about the product. The English of each text is needed before the product can be published.">
      {texts.map((text) => (
        <TextField
          key={text.key}
          label={text.label}
          hint={"hint" in text ? text.hint : undefined}
          error={shown.includes(text.problem) ? text.problem : undefined}
          value={doc[text.key].en}
          onChange={(en) => set(textPatch(text.key, { ...doc[text.key], en }))}
          max={text.max}
          rows={"rows" in text ? text.rows : undefined}
          required
        />
      ))}
      <Translations
        items={texts.map((text) => ({
          label: text.label,
          text: doc[text.key],
          onChange: (next: LocalizedText) => set(textPatch(text.key, next)),
          max: text.max,
          rows: "rows" in text ? text.rows : undefined,
        }))}
      />
    </Section>
  );
}

/**
 * What may be typed as an address: small letters, numbers and single hyphens.
 * Spaces become hyphens and accents are dropped. A hyphen at the end stays
 * while typing and goes when the field is left.
 */
const asAddress = (typed: string) =>
  typed
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-/, "")
    .slice(0, docLimits.slug);

const addressRule = "The address may use only small letters, numbers and hyphens, such as river-channel.";

type CategoryPartProps = PartProps & {
  collections: EditorCollection[];
  /** The address visitors may know, when the product has been public. */
  publicSlug?: string;
};

/** The second part: where the shop lists the product, and the last part of its page address. */
export function CategorySection({ id, doc, set, shown, collections, publicSlug }: CategoryPartProps) {
  const groups = collections.filter((collection) => collection.categories.length > 0);
  const collection = groups.find((group) => group.categories.some((category) => category.id === doc.categoryId));
  const category = collection?.categories.find((candidate) => candidate.id === doc.categoryId);
  const taken = shown.find((problem) => /^Another product already uses the address|^The address may not be/.test(problem));
  const moved = publicSlug !== undefined && doc.slug !== publicSlug;

  return (
    <Section id={id} title="Category and address">
      <div className="flex flex-col gap-2">
        <Field label="Category" hint="The shop lists the product under this category." error={shown.includes("Choose a category.") ? "Choose a category." : undefined} required>
          <Select value={category ? doc.categoryId : ""} onChange={(event) => set({ categoryId: event.target.value })}>
            {category ? null : (
              <option value="" disabled>
                Choose a category
              </option>
            )}
            {groups.map((group) => (
              <optgroup key={group.id} label={group.visible ? group.name : `${group.name} (hidden)`}>
                {group.categories.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.visible ? option.name : `${option.name} (hidden)`}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        {category && !category.visible ? <Hint tone="warning">This category is hidden, so its products are not shown on the website, published or not.</Hint> : null}
        {category?.visible && collection && !collection.visible ? <Hint tone="warning">The collection {collection.name} is hidden, so its products are not shown on the website, published or not.</Hint> : null}
        <Link href="/studio/products/categories" className="flex min-h-11 items-center self-start text-(length:--text-small) text-accent-strong underline underline-offset-4">
          Manage collections and categories
        </Link>
      </div>

      <div className="flex flex-col gap-2">
        <Field
          label="Address"
          hint="The last part of the product's page address. Small letters, numbers and hyphens, such as river-channel."
          error={taken ?? (shown.includes(addressRule) ? addressRule : undefined)}
          required
        >
          <Input
            value={doc.slug}
            onChange={(event) => set({ slug: asAddress(event.target.value) })}
            onBlur={() => {
              if (doc.slug.endsWith("-")) set({ slug: doc.slug.replace(/-+$/, "") });
            }}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>
        <p className="text-(length:--text-small) text-muted wrap-anywhere">
          The page address is <span className="text-foreground">/shop/{doc.slug || "…"}</span>
        </p>
        {publicSlug === undefined ? null : moved ? (
          <Hint>
            Visitors may know this product at /shop/{publicSlug}. Once the new address is published the old one keeps working: whoever opens it is sent on to the new one.
          </Hint>
        ) : (
          <Hint>Visitors may know this address. If you change it, the old one keeps working: whoever opens it is sent on to the new one.</Hint>
        )}
      </div>
    </Section>
  );
}

/** The third part: the price, the days to dispatch, the featured mark and the place in lists. */
export function PriceSection({ id, doc, set, shown }: PartProps) {
  return (
    <Section id={id} title="Price and delivery">
      {/* Both hints take two lines beside each other, so the two fields stand level. */}
      <div className="grid gap-5 md:grid-cols-2">
        <NumberField
          label="Price in rupees"
          hint={'In whole rupees. Left empty, the website says "Price on request".'}
          error={shown.find((problem) => problem.startsWith("The price must be"))}
          value={doc.priceInr}
          onChange={(priceInr) => set({ priceInr })}
          min={1}
          max={docLimits.priceInr}
          sign="₹"
        />
        <NumberField
          label="Delivery days"
          hint="From a confirmed order to dispatch. Leave empty if agreed each time."
          error={shown.find((problem) => problem.startsWith("Delivery days must be"))}
          value={doc.deliveryDays}
          onChange={(deliveryDays) => set({ deliveryDays })}
          min={1}
          max={docLimits.deliveryDays}
        />
      </div>
      <Checkbox checked={doc.featured} onChange={(event) => set({ featured: event.target.checked })}>
        Featured
        <span className="type-caption block">The home page prefers featured products, as the picture of their collection or as the piece of their category.</span>
      </Checkbox>
      <NumberField
        label="Order in lists"
        hint="A product with a smaller number comes first in the shop."
        value={doc.sortOrder}
        onChange={(sortOrder) => set({ sortOrder: sortOrder ?? 0 })}
        max={docLimits.sortOrder}
      />
    </Section>
  );
}

import { z } from "zod";
import type { FieldCondition, FieldOption, FieldType, LocalizedText } from "@/db/schema";
import type { DrawnPicture } from "@/features/media/address";
import { pick } from "@/i18n/localized";
import type { Locale } from "@/i18n/config";
import { sizeClassOf, type SizeClass } from "./summary";

/* -------------------------------------------------------------------------- */
/* The catalogue as the database holds it: text in every language.             */
/* -------------------------------------------------------------------------- */

export type CatalogueImage = DrawnPicture & {
  alt: LocalizedText;
  role: "gallery" | "scene";
  /** True for a design visualization, which is always captioned as one. False for a photograph of a real finished piece, which never is. */
  visualization: boolean;
};

export type CatalogueField = {
  key: string;
  type: FieldType;
  label: LocalizedText;
  hint?: LocalizedText;
  options: FieldOption[];
  required: boolean;
  maxLength?: number;
  min?: number;
  max?: number;
  visibleWhen?: FieldCondition;
};

/** A size or option of a product that a customer can choose when ordering. */
export type CatalogueVariant = {
  id: string;
  name: LocalizedText;
  /** Whole rupees. Missing means the product's own price applies. */
  priceInr?: number;
};

/** A category or a collection of a product. `sortOrder` is its place among the others, as set in Studio: see `listing.ts`. */
export type CataloguePlace = { slug: string; name: LocalizedText; sortOrder: number };

export type CatalogueProduct = {
  /** The product's reference, such as DP001. */
  id: string;
  slug: string;
  name: LocalizedText;
  subtitle: LocalizedText;
  story: LocalizedText;
  material: LocalizedText;
  dimensions: LocalizedText;
  category: CataloguePlace;
  collection: CataloguePlace;
  /** In display order. The first is the main picture. */
  images: CatalogueImage[];
  fields: CatalogueField[];
  /** The sizes and options on offer, in order. Empty for a product that has none. */
  variants: CatalogueVariant[];
  /** Whole rupees. Missing means "Price on request". */
  priceInr?: number;
  deliveryDays?: number;
  /** Marked in Studio. The home page prefers these pieces: see `home.ts`. */
  featured: boolean;
};

/* -------------------------------------------------------------------------- */
/* A product as a page shows it: text in one language.                         */
/* -------------------------------------------------------------------------- */

export type ProductImage = Omit<CatalogueImage, "alt"> & { alt: string };

export type ProductField = Omit<CatalogueField, "label" | "hint" | "options"> & {
  label: string;
  hint?: string;
  options: { value: string; label: string }[];
};

export type ProductVariant = Omit<CatalogueVariant, "name"> & { name: string };

export type ProductPlace = Omit<CataloguePlace, "name"> & { name: string };

export type Product = Omit<
  CatalogueProduct,
  "name" | "subtitle" | "story" | "material" | "dimensions" | "category" | "collection" | "images" | "fields" | "variants"
> & {
  name: string;
  subtitle: string;
  story: string;
  material: string;
  dimensions: string;
  /** How big the piece is, for the shop's size filter. Missing when the size is agreed per order. */
  size?: SizeClass;
  category: ProductPlace;
  collection: ProductPlace;
  images: ProductImage[];
  fields: ProductField[];
  variants: ProductVariant[];
};

/** Picks one language of a product. Text that is not translated yet falls back to English. */
export function localizeProduct(product: CatalogueProduct, locale: Locale): Product {
  return {
    ...product,
    name: pick(product.name, locale),
    subtitle: pick(product.subtitle, locale),
    story: pick(product.story, locale),
    material: pick(product.material, locale),
    dimensions: pick(product.dimensions, locale),
    // Always worked out from the English text: its unit and digits are the ones the rule can read.
    size: sizeClassOf(product.dimensions.en),
    category: { ...product.category, name: pick(product.category.name, locale) },
    collection: { ...product.collection, name: pick(product.collection.name, locale) },
    images: product.images.map((image) => ({ ...image, alt: pick(image.alt, locale) })),
    fields: product.fields.map((field) => ({
      ...field,
      label: pick(field.label, locale),
      hint: field.hint ? pick(field.hint, locale) : undefined,
      options: field.options.map((option) => ({ value: option.value, label: pick(option.label, locale) })),
    })),
    variants: product.variants.map((variant) => ({ ...variant, name: pick(variant.name, locale) })),
  };
}

/** "Baby keepsakes" -> "baby-keepsakes". The same rule the database migration used for category slugs. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/* -------------------------------------------------------------------------- */
/* The starting catalogue file (db/seed/catalogue.json), in the old site's shape. */
/* -------------------------------------------------------------------------- */

const seedFieldSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "select", "number"]).catch("text"),
  label: z.string().min(1),
  hint: z.string().optional(),
  required: z.boolean().default(false),
  maxLength: z.number().int().optional(),
  min: z.number().int().optional(),
  max: z.number().int().optional(),
  options: z.array(z.string()).optional(),
  visibleWhen: z.object({ field: z.string(), value: z.string() }).optional(),
});

export const seedProductSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  subtitle: z.string(),
  category: z.string().min(1),
  /** The old site's name for the collection: large, memory or personal. */
  tier: z.string(),
  story: z.string(),
  material: z.string(),
  dimensions: z.string(),
  image: z.string().min(1),
  scene: z.string().optional(),
  gallery: z.array(z.object({ src: z.string().min(1), alt: z.string() })).default([]),
  fields: z.array(seedFieldSchema).default([]),
  priceInr: z.number().int().positive().nullish(),
});

export type SeedProduct = z.infer<typeof seedProductSchema>;

/** Checks the documents of the seed file, skipping any that are malformed. */
export function parseSeedProducts(documents: unknown[]): SeedProduct[] {
  return documents.flatMap((document) => {
    const result = seedProductSchema.safeParse(document);
    return result.success ? [result.data] : [];
  });
}

/** The three collections, in order, with the old site's name for each. */
export const collectionSeeds = [
  { slug: "furniture-and-spatial-art", name: "Furniture and spatial art", tier: "large" },
  { slug: "memory-art", name: "Memory art", tier: "memory" },
  { slug: "personal-art-and-gifts", name: "Personal art and gifts", tier: "personal" },
] as const;

/**
 * Turns the seed file into catalogue products, exactly as the database holds
 * them after `npm run db:setup`. Used to fill an empty database, and to show
 * the catalogue on a computer that has no database connection.
 */
export function catalogueFromSeed(documents: unknown[]): CatalogueProduct[] {
  /** The category names met so far. A category's place in the list is its number, as the database migration numbers them. */
  const categoryNames: string[] = [];

  return parseSeedProducts(documents).map((seed) => {
    const collection = collectionSeeds.find((item) => item.tier === seed.tier) ?? collectionSeeds[2];
    if (!categoryNames.includes(seed.category)) categoryNames.push(seed.category);

    // The gallery in its order; then the main picture and the room scene if the gallery lacks them.
    const pictures = [...seed.gallery];
    if (!pictures.some((picture) => picture.src === seed.image)) {
      pictures.unshift({ src: seed.image, alt: seed.name });
    }
    if (seed.scene && !pictures.some((picture) => picture.src === seed.scene)) {
      pictures.push({ src: seed.scene, alt: seed.name });
    }
    const seen = new Set<string>();
    const images = pictures.flatMap((picture): CatalogueImage[] => {
      if (seen.has(picture.src)) return [];
      seen.add(picture.src);
      return [
        {
          src: picture.src,
          alt: { en: picture.alt || seed.name },
          role: picture.src === seed.scene ? "scene" : "gallery",
          visualization: true,
          focalX: 50,
          focalY: 50,
        },
      ];
    });

    return {
      id: seed.id,
      slug: seed.slug,
      name: { en: seed.name },
      subtitle: { en: seed.subtitle },
      story: { en: seed.story },
      material: { en: seed.material },
      dimensions: { en: seed.dimensions },
      category: { slug: slugify(seed.category), name: { en: seed.category }, sortOrder: categoryNames.indexOf(seed.category) },
      collection: { slug: collection.slug, name: { en: collection.name }, sortOrder: collectionSeeds.indexOf(collection) },
      images,
      fields: seed.fields.map((field) => ({
        key: field.id,
        type: field.type,
        label: { en: field.label },
        hint: field.hint ? { en: field.hint } : undefined,
        options: (field.options ?? []).map((option) => ({ value: option, label: { en: option } })),
        required: field.required,
        maxLength: field.maxLength,
        min: field.min,
        max: field.max,
        visibleWhen: field.visibleWhen,
      })),
      variants: [],
      priceInr: seed.priceInr ?? undefined,
      deliveryDays: undefined,
      featured: false,
    };
  });
}

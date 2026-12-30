import { z } from "zod";

/** One question on a product's order form (colour, size, city, timing ...). */
export const productFieldSchema = z.object({
  id: z.string(),
  type: z.enum(["text", "select", "number"]).catch("text"),
  label: z.string(),
  hint: z.string().optional(),
  required: z.boolean().default(false),
  maxLength: z.number().optional(),
  options: z.array(z.string()).optional(),
  /** Show this question only when another answer has this value. */
  visibleWhen: z.object({ field: z.string(), value: z.string() }).optional(),
});

export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  subtitle: z.string(),
  category: z.string(),
  tier: z.string(),
  story: z.string(),
  material: z.string(),
  dimensions: z.string(),
  image: z.string(),
  scene: z.string().optional(),
  gallery: z.array(z.object({ src: z.string(), alt: z.string() })).default([]),
  fields: z.array(productFieldSchema).default([]),
  /** Whole rupees. Missing means the price is agreed with the customer. */
  priceInr: z.number().int().positive().nullish(),
});

export type Product = z.infer<typeof productSchema>;
export type ProductField = z.infer<typeof productFieldSchema>;

/** Turns stored product documents into checked products, skipping any that are malformed. */
export function parseProducts(documents: unknown[]): Product[] {
  return documents.flatMap((document) => {
    const result = productSchema.safeParse(document);
    return result.success ? [result.data] : [];
  });
}

/** Categories in the order they first appear, with their products. */
export function groupByCategory(products: Product[]): { category: string; products: Product[] }[] {
  const groups = new Map<string, Product[]>();
  for (const product of products) {
    groups.set(product.category, [...(groups.get(product.category) ?? []), product]);
  }
  return [...groups].map(([category, items]) => ({ category, products: items }));
}

/** "Baby keepsakes" -> "baby-keepsakes", for links to a category section. */
export function categoryAnchor(category: string): string {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

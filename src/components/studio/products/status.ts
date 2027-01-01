import type { ProductStatus } from "@/db/schema";

/**
 * How each product status is named and coloured in Studio, the same in the
 * list and in the editor. Blue is work that is not public yet, as for
 * "Unpublished changes". Amber is kept for what may be lost: "Unsaved changes".
 */
export const productStatusDisplay: Record<ProductStatus, { label: string; tone: "success" | "info" | "neutral" }> = {
  published: { label: "Published", tone: "success" },
  draft: { label: "Draft", tone: "info" },
  hidden: { label: "Hidden", tone: "neutral" },
};

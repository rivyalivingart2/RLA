import type { ContentStatus } from "@/db/schema";

type Display = { label: string; tone: "success" | "info" | "warning" | "neutral" };

/**
 * How the status of a product, an article, a page, a question or a section is
 * named and coloured in Studio, the same in every list and editor. Blue is
 * work that is not public yet, as for "Unpublished changes". Amber is kept for
 * what may be lost: "Unsaved changes".
 */
export const statusDisplay: Record<ContentStatus, Display> = {
  published: { label: "Published", tone: "success" },
  draft: { label: "Draft", tone: "info" },
  hidden: { label: "Hidden", tone: "neutral" },
};

/** What may stand beside a status: a saved draft that is not published, and changes that are not even saved. */
export const unpublishedChanges: Display = { label: "Unpublished changes", tone: "info" };
export const unsavedChanges: Display = { label: "Unsaved changes", tone: "warning" };

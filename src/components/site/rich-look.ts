/*
 * The looks of a written text, for the page that shows it (rich-text.tsx) and
 * for the writing area in Studio. In a file of its own, so that Studio does not
 * load the fixed texts of the public site with it.
 */

/**
 * How each part of a written text looks. The writing area in Studio gives its
 * parts the same classes, so a text looks there as it will on the page.
 * Every part brings the room above it, and the first one none. A picture has
 * the same room under it, so what follows does not seem to be its caption.
 */
export const richLook = {
  heading2: "type-h3 mt-10 first:mt-0",
  heading3: "mt-8 font-sans text-(length:--text-body) font-semibold tracking-normal first:mt-0",
  paragraph: "mt-4 text-muted first:mt-0 in-[li]:mt-2 in-[blockquote]:text-foreground",
  bulletList: "mt-4 list-disc pl-5 text-muted first:mt-0 in-[li]:mt-2",
  orderedList: "mt-4 list-decimal pl-5 text-muted first:mt-0 in-[li]:mt-2",
  listItem: "mt-2 first:mt-0",
  blockquote: "type-lead mt-6 border-l border-line-strong pl-5 first:mt-0 sm:pl-6",
  picture: "my-8 first:mt-0 last:mb-0",
  bold: "font-semibold text-foreground",
  link: "text-accent-strong underline decoration-line-strong underline-offset-4 transition-colors duration-(--duration-micro) hover:decoration-current",
} as const;

/** The width of a picture's frame divided by its height: its own, except for a very tall or a very wide one. */
export const pictureShape = ({ width, height }: { width?: number; height?: number }): number => (width && height ? Math.min(Math.max(width / height, 3 / 5), 3) : 3 / 2);
/** Ends a caption with a stop, when words follow it. */
export const sentence = (text: string) => (/[.!?।…]$/u.test(text) ? text : `${text}.`);

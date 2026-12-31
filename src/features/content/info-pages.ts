/**
 * The information pages: where each lives, how it is laid out, and its pictures.
 * Their words are in the `pages` table (edited in Studio); only the arrangement
 * is decided here. Every picture is a design visualization and is captioned so.
 *
 *  - statement: a large opening line, two pictures, then each part as heading beside text.
 *  - steps:     the parts are a sequence, so they are numbered, beside one picture.
 *  - groups:    large parts (level 2 headings) that each hold smaller ones (level 3), with one picture a part.
 */
export const infoPages = {
  about: {
    path: "/about",
    layout: "statement",
    images: [
      { src: "/media/product-scene-001-16x9.webp", alt: "table", width: 1672, height: 941 },
      { src: "/media/product-hero-020-4x5.webp", alt: "garland", width: 1122, height: 1402 },
    ],
    next: [
      { path: "/process", label: "toProcess" },
      { path: "/materials-care", label: "toMaterials" },
    ],
  },
  process: {
    path: "/process",
    layout: "steps",
    images: [{ src: "/media/product-scene-003-16x9.webp", alt: "coffeeTable", width: 1672, height: 941 }],
    next: [
      { path: "/shop", label: "toShop" },
      { path: "/materials-care", label: "toMaterials" },
    ],
  },
  "materials-care": {
    path: "/materials-care",
    layout: "groups",
    images: [
      { src: "/media/product-hero-029-4x5.webp", alt: "coasters", width: 1122, height: 1402 },
      { src: "/media/product-hero-016-4x5.webp", alt: "cube", width: 1122, height: 1402 },
    ],
    next: [
      { path: "/contact", label: "toContact" },
      { path: "/process", label: "toProcess" },
    ],
  },
} as const;

export type InfoSlug = keyof typeof infoPages;

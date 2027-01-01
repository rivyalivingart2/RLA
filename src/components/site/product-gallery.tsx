"use client";

import { Expand } from "lucide-react";
import { useState } from "react";
import type { ProductImage } from "@/features/products/types";
import { LargeView } from "./large-view";
import { PictureMark, SitePicture, visualizationCaption } from "./picture";

type ProductGalleryProps = {
  images: ProductImage[];
  productName: string;
  labels: { zoom: string; pictureOf: string; previous: string; next: string; close: string; visualization: string; visualizationNote: string; visualizationNoteMixed: string };
};

/**
 * A product's pictures: the main one large, the rest beside or below it.
 * Pressing any picture opens it as large as the screen allows (`LargeView`).
 * A design visualization says that it is one; a photograph of a real finished
 * piece never does.
 */
export function ProductGallery({ images, productName, labels }: ProductGalleryProps) {
  const [open, setOpen] = useState<number | null>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const position = (index: number) => labels.pictureOf.replace("{number}", String(index + 1)).replace("{total}", String(images.length));
  const { marked, note } = visualizationCaption(images, labels);
  // Under the first picture they stand two in a row. With an even number one would stand alone, beside an empty place: it has the row to itself.
  const scene = images.findIndex((image, index) => index > 0 && image.role === "scene");
  const alone = images.length % 2 > 0 ? -1 : scene > 0 ? scene : images.length - 1;

  return (
    // Dense: a room scene in the middle of the list may take a row of its own, and the picture after it fills the place left beside the one before it.
    <div className="grid grid-flow-dense grid-cols-2 gap-3 sm:gap-4">
      {images.map((image, index) => {
        const wide = index > 0 && index === alone;
        const scenic = wide && image.role === "scene";
        return (
          <button
            key={image.src}
            type="button"
            onClick={(event) => {
              setOpener(event.currentTarget);
              setOpen(index);
            }}
            aria-label={`${labels.zoom}. ${position(index)}${marked && image.visualization ? `. ${labels.visualization}` : ""}`}
            className={`group relative overflow-hidden rounded-(--radius-image) border border-line bg-surface ${
              index === 0 ? "col-span-2 aspect-[4/5] sm:aspect-[5/4]" : scenic ? "col-span-2 aspect-video" : wide ? "col-span-2 aspect-[5/4]" : "aspect-[4/5]"
            }`}
          >
            <SitePicture
              picture={image}
              alt={image.alt}
              priority={index === 0}
              sizes={index === 0 || wide ? "(min-width: 1024px) 55vw, 92vw" : "(min-width: 1024px) 27vw, 45vw"}
              frame={scenic ? 16 / 9 : wide ? 5 / 4 : 4 / 5}
              className="transition-transform duration-700 ease-(--ease-luxury) group-hover:scale-[1.03] motion-reduce:transition-none"
            />
            {marked && image.visualization ? <PictureMark>{labels.visualization}</PictureMark> : null}
            <span aria-hidden="true" className="absolute bottom-2 right-2 grid size-10 place-items-center rounded-full bg-scrim text-foreground opacity-0 backdrop-blur-sm transition-opacity duration-(--duration-hover) group-hover:opacity-100 group-focus-visible:opacity-100">
              <Expand className="size-4" />
            </span>
          </button>
        );
      })}
      {note ? <p className="type-caption col-span-2">{note}</p> : null}

      <LargeView
        pictures={images.map((image, index) => ({ picture: image, alt: image.alt, title: productName, text: image.visualization ? `${position(index)}. ${labels.visualization}.` : position(index) }))}
        open={open}
        onOpen={setOpen}
        opener={opener}
        labels={labels}
      />
    </div>
  );
}

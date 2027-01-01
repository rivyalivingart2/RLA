"use client";

import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { ProductImage } from "@/features/products/types";
import { PictureMark, SitePicture, visualizationCaption } from "./picture";

type ProductGalleryProps = {
  images: ProductImage[];
  productName: string;
  labels: { zoom: string; pictureOf: string; previous: string; next: string; close: string; visualization: string; visualizationNote: string; visualizationNoteMixed: string };
};

/**
 * A product's pictures: the main one large, the rest beside or below it.
 * Pressing any picture opens it as large as the screen allows, with arrows
 * (and the arrow keys) to move through the rest. A design visualization
 * says that it is one; a photograph of a real finished piece never does.
 */
export function ProductGallery({ images, productName, labels }: ProductGalleryProps) {
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? null : images[open];
  const step = (by: number) => setOpen((index) => (index === null ? null : (index + by + images.length) % images.length));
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
            onClick={() => setOpen(index)}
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

      <Dialog open={current !== null} onOpenChange={(next) => (next ? null : setOpen(null))}>
        {current && open !== null ? (
          <DialogContent
            title={productName}
            description={current.visualization ? `${position(open)}. ${labels.visualization}.` : position(open)}
            closeLabel={labels.close}
            className="sm:w-[min(72rem,calc(100vw-3rem))]"
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") step(-1);
              if (event.key === "ArrowRight") step(1);
            }}
          >
            {/* The window is at most 90% of the screen high. What is above and below the picture takes up to 16rem of that, so the arrows stay in view. */}
            <div className="relative h-[clamp(14rem,90dvh-16rem,48rem)]">
              <SitePicture picture={current} alt={current.alt} sizes="(min-width: 640px) 70rem, 100vw" whole />
            </div>
            {images.length > 1 ? (
              <div className="mt-4 flex justify-center gap-3">
                <button type="button" onClick={() => step(-1)} aria-label={labels.previous} className={arrow}>
                  <ChevronLeft className="size-5" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => step(1)} aria-label={labels.next} className={arrow}>
                  <ChevronRight className="size-5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

const arrow =
  "grid size-12 place-items-center rounded-full border border-line-strong text-foreground transition-colors duration-(--duration-micro) hover:border-gold hover:text-accent-strong";

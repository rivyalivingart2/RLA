import Link from "next/link";
import type { ReactNode } from "react";
import type { ProductSummary } from "@/features/products/summary";
import { cn } from "@/lib/utils";
import { SitePicture } from "./picture";

type ProductCardProps = {
  product: ProductSummary;
  href: string;
  /** "Price on request", or the price. */
  price: string;
  priority?: boolean;
  /** How wide the card is shown, for choosing the picture size. */
  sizes?: string;
  /** Buttons laid over the picture's corner: save, quick view. */
  children?: ReactNode;
  className?: string;
};

/** A piece in a list: its picture, name, what it is, and its price. The whole card is one link. */
export function ProductCard({
  product,
  href,
  price,
  priority = false,
  sizes = "(min-width: 1024px) 30vw, 46vw",
  children,
  className,
}: ProductCardProps) {
  return (
    <article className={cn("group relative", className)}>
      <Link href={href} className="tilt-card block">
        <div className="shine relative aspect-[4/5] overflow-hidden rounded-(--radius-image) border border-line bg-surface transition-colors duration-(--duration-hover) group-hover:border-gold">
          {product.image ? (
            <SitePicture
              picture={product.image}
              alt={product.image.alt}
              sizes={sizes}
              frame={4 / 5}
              priority={priority}
              className="transition-transform duration-700 ease-(--ease-luxury) group-hover:scale-[1.05] motion-reduce:transition-none"
            />
          ) : null}
        </div>
        <h3 className="mt-3 transition-colors duration-(--duration-micro) group-hover:text-accent-strong">{product.name}</h3>
        <p className="type-caption mt-1">{product.subtitle}</p>
        <p className="mt-1 text-(length:--text-small) text-accent">{price}</p>
      </Link>
      {children ? <div className="absolute right-2 top-2 flex flex-col gap-2">{children}</div> : null}
    </article>
  );
}

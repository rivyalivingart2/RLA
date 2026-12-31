import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/features/products/types";

export function ProductCard({ product, href, priority = false }: { product: Product; href: string; priority?: boolean }) {
  const image = product.images[0];
  return (
    <Link href={href} className="tilt-card reveal group block">
      <div className="shine relative aspect-[4/5] overflow-hidden rounded-(--radius-image) border border-line bg-surface transition-colors duration-(--duration-hover) group-hover:border-gold">
        {image ? (
          <Image
            src={image.src}
            alt={image.alt}
            fill
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 92vw"
            priority={priority}
            className="object-cover transition-transform duration-700 group-hover:scale-[1.05] motion-reduce:transition-none"
          />
        ) : null}
      </div>
      <h3 className="mt-4 group-hover:text-accent">{product.name}</h3>
      <p className="mt-1 text-sm text-muted">{product.subtitle}</p>
    </Link>
  );
}

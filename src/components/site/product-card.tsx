import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/features/products/types";

export function ProductCard({
  product,
  priority = false,
}: {
  product: Product;
  priority?: boolean;
}) {
  return (
    <Link
      href={`/products/${product.slug}`}
      className="tilt-card reveal group block"
    >
      <div className="shine relative aspect-[4/5] overflow-hidden rounded-[var(--radius-image)] border border-line bg-surface transition-colors duration-300 group-hover:border-gold">
        <Image
          src={product.image}
          alt={product.gallery[0]?.alt ?? product.name}
          fill
          sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 92vw"
          priority={priority}
          className="object-cover transition-transform duration-700 group-hover:scale-[1.05] motion-reduce:transition-none"
        />
      </div>
      <h3 className="mt-4 group-hover:text-accent">{product.name}</h3>
      <p className="mt-1 text-sm text-muted">{product.subtitle}</p>
    </Link>
  );
}

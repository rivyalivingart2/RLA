import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

type StarsProps = {
  /** 1 to 5. */
  rating: number;
  /** Read out instead of the stars: "4 out of 5". */
  label: string;
  className?: string;
};

/** A rating as five stars. Only for one a customer really gave. */
export function Stars({ rating, label, className }: StarsProps) {
  return (
    <span role="img" aria-label={label} className={cn("flex gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} aria-hidden="true" className={value <= Math.round(rating) ? "size-4 fill-gold text-gold" : "size-4 text-line-strong"} />
      ))}
    </span>
  );
}

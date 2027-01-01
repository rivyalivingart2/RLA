import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * The site's button. Use `buttonVariants()` to give a link the same look:
 *   <Link href="/en/shop" className={buttonVariants({ variant: "outline" })}>…</Link>
 * or pass `asChild` to keep the Button's props:  <Button asChild><Link …/></Button>
 */
export const buttonVariants = cva(
  [
    "type-nav inline-flex items-center justify-center gap-3 rounded-(--radius-button) border text-center",
    "transition-[background-color,border-color,color,scale] duration-(--duration-hover) ease-(--ease-luxury)",
    "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    "[&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        /** The one main action of a page or form. Gold, with dark green text. */
        primary: "border-transparent bg-button text-button-text hover:bg-button-hover",
        /** A second action beside a primary one. */
        outline: "border-gold text-foreground hover:bg-gold hover:text-button-text",
        /** A quiet action inside a card, toolbar or Studio table. */
        ghost: "border-transparent text-foreground hover:bg-surface-raised",
        /** Removes or cancels something. */
        danger: "border-error text-error hover:bg-error hover:text-button-text",
      },
      size: {
        /** 48 px tall: the size for anything a finger presses. */
        md: "min-h-12 px-6 py-3",
        /** 40 px tall with a mouse, for dense Studio screens; 44 px where a finger presses. */
        sm: "min-h-10 px-4 py-2 pointer-coarse:min-h-11",
        /** A square button holding only an icon. Always give it an aria-label. */
        icon: "size-12",
      },
      wide: { true: "w-full", false: "" },
    },
    defaultVariants: { variant: "primary", size: "md", wide: false },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    /** Render the child element (for example a Link) with the button's look. */
    asChild?: boolean;
    /** Shows a spinner and stops further presses while a form is being saved. */
    loading?: boolean;
  };

export function Button({ className, variant, size, wide, asChild = false, loading = false, children, disabled, ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, wide }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button type="button" className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

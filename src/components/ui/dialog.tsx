"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A window above the page: a question that needs an answer, a quick view,
 * or the phone menu. Focus is kept inside it, Escape and a press outside
 * close it, and focus returns to the button that opened it.
 *
 *   <Dialog>
 *     <DialogTrigger asChild><Button>Open</Button></DialogTrigger>
 *     <DialogContent title="Remove this photo?" closeLabel="Close">…</DialogContent>
 *   </Dialog>
 */
export const Dialog = RadixDialog.Root;
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;
/** What a `DialogScreen` is called, and what a screen reader says after that. A `DialogContent` brings its own. */
export const DialogTitle = RadixDialog.Title;
export const DialogDescription = RadixDialog.Description;

const contentVariants = cva(
  [
    "fixed z-(--z-dialog) flex flex-col bg-surface-raised text-foreground shadow-dialog outline-none",
    "duration-(--duration-component) ease-(--ease-luxury) data-[state=open]:animate-in data-[state=closed]:animate-out",
    "data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0",
  ],
  {
    variants: {
      placement: {
        /** Centred on larger screens; rises from the bottom edge on a phone, within thumb reach. */
        center: [
          "inset-x-0 bottom-0 max-h-[90dvh] rounded-t-(--radius-card) p-6",
          "data-[state=open]:slide-in-from-bottom-6 data-[state=closed]:slide-out-to-bottom-6",
          "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[min(36rem,calc(100vw-3rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-(--radius-card) sm:p-8",
          "sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:zoom-out-95",
        ],
        /** A panel from the right edge: the phone menu, filters, quick view. */
        side: [
          "inset-y-0 right-0 w-full p-6 sm:w-96",
          "data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right",
        ],
      },
    },
    defaultVariants: { placement: "center" },
  },
);

type DialogContentProps = Omit<ComponentProps<typeof RadixDialog.Content>, "title"> &
  VariantProps<typeof contentVariants> & {
    /** Read out when the dialog opens, and shown as its heading unless `hideTitle` is set. */
    title: string;
    description?: ReactNode;
    hideTitle?: boolean;
    /** Name of the close button for screen readers, in the page's language. */
    closeLabel: string;
  };

export function DialogContent({ title, description, hideTitle = false, closeLabel, placement, className, children, ...props }: DialogContentProps) {
  return (
    <RadixDialog.Portal>
      {/* On the same layer as the windows, so that a question asked over an open window dims that window as well. */}
      <RadixDialog.Overlay className="fixed inset-0 z-(--z-dialog) bg-scrim backdrop-blur-sm duration-(--duration-component) data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0" />
      <RadixDialog.Content
        className={cn(contentVariants({ placement }), className)}
        {...(description ? {} : { "aria-describedby": undefined })}
        {...props}
      >
        <div className="flex items-start justify-between gap-4">
          <RadixDialog.Title className={cn("type-h3", hideTitle && "sr-only")}>{title}</RadixDialog.Title>
          <RadixDialog.Close
            aria-label={closeLabel}
            className="-mr-3 -mt-3 ml-auto grid size-12 shrink-0 place-items-center rounded-(--radius-button) text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong"
          >
            <X className="size-5" aria-hidden="true" />
          </RadixDialog.Close>
        </div>
        {description ? <RadixDialog.Description className="mt-2 text-muted">{description}</RadixDialog.Description> : null}
        {/* A little wider than what it holds: this box cuts off what passes its edge, and the focus ring of a field lies just outside the field. */}
        <div className="-mx-2 -mb-2 mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-2 pt-2">{children}</div>
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}

/**
 * A window over the whole screen, on the darkest ground of the site, for
 * looking closely at one thing. It lays out nothing by itself: what stands in
 * it brings a `DialogTitle` and a `DialogClose`.
 */
export function DialogScreen({ className, ...props }: ComponentProps<typeof RadixDialog.Content>) {
  const fades = "duration-(--duration-component) data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0";
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className={cn("fixed inset-0 z-(--z-dialog) bg-background", fades)} />
      <RadixDialog.Content className={cn("fixed inset-x-0 top-0 z-(--z-dialog) h-dvh text-foreground outline-none", fades, className)} {...props} />
    </RadixDialog.Portal>
  );
}

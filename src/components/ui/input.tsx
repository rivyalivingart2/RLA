"use client";

import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { useFieldControl } from "./field";

/**
 * Shared look of text fields. 16 px text so iPhones do not zoom in, 48 px tall
 * with its border (so it lines up with a button beside it),
 * a gold border that brightens on focus and turns to the error colour when invalid.
 */
export const controlClasses = cn(
  "w-full min-h-12 rounded-(--radius-field) border border-control bg-surface px-4 py-2.75",
  "text-(length:--text-field) leading-normal text-foreground placeholder:text-muted/70",
  "transition-[border-color,box-shadow] duration-(--duration-micro)",
  "hover:border-gold focus-visible:border-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
  "aria-invalid:border-error aria-invalid:focus-visible:ring-error/40",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return <input type={type} className={cn(controlClasses, className)} {...useFieldControl()} {...props} />;
}

export function Textarea({ className, rows = 4, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={rows} className={cn(controlClasses, "resize-y", className)} {...useFieldControl()} {...props} />;
}

/**
 * A choice from a list. This is the browser's own select, so a phone shows its
 * familiar full-screen picker and the field works before any script loads.
 */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select className={cn(controlClasses, "appearance-none truncate pr-11", className)} {...useFieldControl()} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-accent" />
    </div>
  );
}

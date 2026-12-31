import { Check } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

type ChoiceProps = Omit<ComponentProps<"input">, "type" | "children"> & {
  /** The text beside the box. It is part of the press target. */
  children: ReactNode;
  /** Shown under the label when the choice is required and missing. */
  error?: string;
};

const boxClasses = cn(
  "peer size-6 shrink-0 appearance-none border border-control bg-surface",
  "transition-[background-color,border-color] duration-(--duration-micro)",
  "hover:border-gold checked:border-gold checked:bg-gold",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
  "aria-invalid:border-error disabled:cursor-not-allowed disabled:opacity-50",
);

/**
 * A tick box with its label, for example the consent line of the order form.
 * The browser's own checkbox underneath, so it works before any script loads.
 */
export function Checkbox({ children, className, error, id, ...props }: ChoiceProps) {
  const errorId = error && id ? `${id}-error` : undefined;
  return (
    <div className={className}>
      <label className="flex min-h-12 cursor-pointer items-start gap-3 py-3 has-disabled:cursor-not-allowed">
        <span className="relative mt-0.5 grid place-items-center">
          <input
            type="checkbox"
            id={id}
            className={cn(boxClasses, "rounded-[4px]")}
            aria-invalid={error ? true : undefined}
            aria-describedby={errorId}
            {...props}
          />
          <Check
            aria-hidden="true"
            strokeWidth={3}
            className="pointer-events-none absolute size-4 text-button-text opacity-0 peer-checked:opacity-100"
          />
        </span>
        <span className="text-(length:--text-body) leading-normal">{children}</span>
      </label>
      {error ? (
        <p id={errorId} className="text-(length:--text-small) text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** One option of a set of radio buttons. Put several with the same `name` inside a <fieldset> with a <legend>. */
export function Radio({ children, className, ...props }: Omit<ChoiceProps, "error">) {
  return (
    <label className={cn("flex min-h-12 cursor-pointer items-center gap-3 py-2 has-disabled:cursor-not-allowed", className)}>
      <span className="relative grid place-items-center">
        <input type="radio" className={cn(boxClasses, "rounded-full checked:bg-surface")} {...props} />
        <span aria-hidden="true" className="pointer-events-none absolute size-2.5 rounded-full bg-gold opacity-0 peer-checked:opacity-100" />
      </span>
      <span className="text-(length:--text-body) leading-normal">{children}</span>
    </label>
  );
}

"use client";

import { cn } from "@/lib/utils";
import { ApprovalWindow, PriceWindow, ReopenWindow } from "./approval-windows";
import type { Agreement } from "./order-words";
import { Part } from "./part";
import { textButton } from "./text-button";

/** The price agreed with the customer, and what they approved: one line for the price and one for each item. */
export function PricePart({ of }: { of: Agreement }) {
  const open = of.lines.some((line) => !line.approved);
  const approved = of.lines.some((line) => line.approved);
  return (
    <Part title="Price and approval">
      {(onDone) => (
        <>
          <div className="mt-1 flex items-center justify-between gap-4 border-b border-line py-1">
            <p>
              <span className="block text-(length:--text-small) text-muted">Agreed price</span>
              <span className={of.agreedPriceInr === null ? "text-muted" : "font-semibold"}>{of.agreed}</span>
            </p>
            <PriceWindow
              of={of}
              onDone={onDone}
              trigger={
                <button type="button" className={textButton}>
                  {of.agreedPriceInr === null ? "Write it down" : "Change"}
                  <span className="sr-only">{of.agreedPriceInr === null ? ": the agreed price" : " the agreed price"}</span>
                </button>
              }
            />
          </div>
          <dl>
            {of.lines.map((line) => (
              <div key={line.item} className="flex items-baseline justify-between gap-4 border-b border-line py-2">
                <dt>{line.name}</dt>
                <dd className={cn("text-right text-(length:--text-small)", line.approved || of.closed ? "text-muted" : "text-warning")}>{line.text}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-1 flex flex-wrap gap-x-6">
            {open ? (
              <ApprovalWindow
                of={of}
                onDone={onDone}
                trigger={
                  <button type="button" className={textButton}>
                    Record an approval
                  </button>
                }
              />
            ) : null}
            {approved ? (
              <ReopenWindow
                of={of}
                onDone={onDone}
                trigger={
                  <button type="button" className={textButton}>
                    Take an approval back
                  </button>
                }
              />
            ) : null}
          </div>
        </>
      )}
    </Part>
  );
}

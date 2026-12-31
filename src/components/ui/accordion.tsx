"use client";

import { Plus } from "lucide-react";
import { Accordion as RadixAccordion } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A list of questions that open one at a time, for the FAQ and for long
 * product details.
 *
 *   <Accordion>
 *     <AccordionItem value="care" question="How do I care for a resin piece?">…</AccordionItem>
 *   </Accordion>
 */
export function Accordion({ className, defaultValue, children }: { className?: string; defaultValue?: string; children: ReactNode }) {
  return (
    <RadixAccordion.Root type="single" collapsible defaultValue={defaultValue} className={cn("flex flex-col", className)}>
      {children}
    </RadixAccordion.Root>
  );
}

type AccordionItemProps = { value: string; question: string; children: ReactNode; className?: string };

export function AccordionItem({ value, question, children, className }: AccordionItemProps) {
  return (
    <RadixAccordion.Item value={value} className={cn("border-b border-line", className)}>
      <RadixAccordion.Header asChild>
        <h3 className="font-sans text-(length:--text-body) tracking-normal">
          <RadixAccordion.Trigger className="group flex min-h-14 w-full items-center justify-between gap-6 py-4 text-left font-semibold leading-snug transition-colors duration-(--duration-micro) hover:text-accent-strong">
            {question}
            <Plus
              aria-hidden="true"
              className="size-5 shrink-0 text-accent transition-transform duration-(--duration-component) ease-(--ease-luxury) group-data-[state=open]:rotate-45"
            />
          </RadixAccordion.Trigger>
        </h3>
      </RadixAccordion.Header>
      <RadixAccordion.Content className="overflow-hidden text-muted data-[state=closed]:animate-[accordion-close_var(--duration-component)_var(--ease-luxury)] data-[state=open]:animate-[accordion-open_var(--duration-component)_var(--ease-luxury)]">
        <div className="max-w-(--container-text) pb-5">{children}</div>
      </RadixAccordion.Content>
    </RadixAccordion.Item>
  );
}

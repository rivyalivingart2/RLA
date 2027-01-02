"use client";

import { Check, Copy } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";

type CopyButtonProps = Pick<ComponentProps<typeof Button>, "size" | "className"> & {
  text: string;
  label: string;
  copiedLabel: string;
  /** What it copies, for a screen reader, where several stand together. */
  about?: string;
};

/** Copies a text (the order details, say) so it can be pasted into a chat. */
export function CopyButton({ text, label, copiedLabel, about, ...look }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 4000);
    } catch {
      setCopied(false); // Copying is blocked: the details stay readable on the page.
    }
  };
  return (
    <Button variant="outline" onClick={copy} {...look}>
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span aria-live="polite">
        {copied ? copiedLabel : label}
        {about ? <span className="sr-only">: {about}</span> : null}
      </span>
    </Button>
  );
}

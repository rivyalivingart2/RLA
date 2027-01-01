"use client";

import type { MouseEvent, ReactNode } from "react";

/**
 * Around the public page in a preview. Its links are the real ones, so
 * pressing one would take the person out of the preview: here they open in a
 * new tab. The link is marked before it handles the press itself.
 */
export function NewTabLinks({ children }: { children: ReactNode }) {
  const onClickCapture = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!(link instanceof HTMLAnchorElement)) return;
    link.target = "_blank";
    link.rel = "noopener";
  };
  return <div onClickCapture={onClickCapture}>{children}</div>;
}

"use client";

import { useState } from "react";
import { usePageLeft } from "@/components/use-page-left";

/**
 * The state of a window that opens over the page: whether it is open, the way
 * to open or close it, and a number to give the window as its `key`.
 *
 * A window that was open when the page was left, or still fading out, would be
 * there again when the person comes back (`usePageLeft`). So it is closed then
 * and the number changes, which makes the page come back with a new, closed
 * window.
 */
export function useWindow(): [open: boolean, setOpen: (open: boolean) => void, life: number] {
  const [open, setOpen] = useState(false);
  const [life, setLife] = useState(0);
  usePageLeft(() => {
    setOpen(false);
    setLife((before) => before + 1);
  });
  return [open, setOpen, life];
}

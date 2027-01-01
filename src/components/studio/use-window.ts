"use client";

import { useLayoutEffect, useState } from "react";

/**
 * The state of a window that opens over the page: whether it is open, the way
 * to open or close it, and a number to give the window as its `key`.
 *
 * Next keeps a page that was left alive, out of sight, and shows it again when
 * the person comes back. A window that was open then, or still fading out,
 * would be there again. So when the page is left the window is closed and the
 * number changes, which makes the page come back with a new, closed window.
 */
export function useWindow(): [open: boolean, setOpen: (open: boolean) => void, life: number] {
  const [open, setOpen] = useState(false);
  const [life, setLife] = useState(0);
  useLayoutEffect(
    () => () => {
      setOpen(false);
      setLife((before) => before + 1);
    },
    [],
  );
  return [open, setOpen, life];
}

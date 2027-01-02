"use client";

import { useEffectEvent, useLayoutEffect } from "react";

/**
 * Runs something when the page is left.
 *
 * Next keeps a page that was left alive, out of sight, and shows it again as
 * it was when the person comes back. Until then a film would go on being
 * heard, and then a window would still stand open over the page. Whatever
 * must stop or close is told here.
 */
export function usePageLeft(then: () => void): void {
  const leave = useEffectEvent(then);
  useLayoutEffect(() => () => leave(), []);
}

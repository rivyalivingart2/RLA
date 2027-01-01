"use client";

import { useEffect, useRef, type ComponentProps } from "react";

/** What is left free between the bar and whatever the browser scrolls into view, in pixels. */
export const barGap = 12;

/**
 * A bar that stays in view over the page, at the top or the bottom of the
 * screen (give it the `sticky` classes, with `top-0` or `bottom-0`).
 *
 * While it is there the browser is told how much of the screen it takes, so
 * whatever the browser scrolls into view (the field that gets keyboard focus, a
 * part jumped to) stops clear of the bar, not under it. When the bar goes, or
 * its page is left, the browser has the whole screen again.
 */
export function StickyBar(props: ComponentProps<"div">) {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const page = document.documentElement;
    const tell = () => {
      const { position, top } = getComputedStyle(element);
      const room = position === "sticky" ? `${Math.ceil(element.getBoundingClientRect().height) + barGap}px` : "";
      page.style.scrollPaddingTop = top === "0px" ? room : "";
      page.style.scrollPaddingBottom = top === "0px" ? "" : room;
    };
    tell();
    const watcher = new ResizeObserver(tell);
    watcher.observe(element);
    // Its place may change with the width of the window, which need not change its height.
    window.addEventListener("resize", tell);
    return () => {
      watcher.disconnect();
      window.removeEventListener("resize", tell);
      page.style.scrollPaddingTop = "";
      page.style.scrollPaddingBottom = "";
    };
  }, []);

  return <div ref={bar} {...props} />;
}

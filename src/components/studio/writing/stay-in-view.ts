"use client";

import { useEffect, type RefObject } from "react";
import { barGap } from "../sticky-bar";

/** How much of the top of the screen the page's bar of actions takes: `StickyBar` tells the browser. Nothing on a phone, where it is at the bottom. */
const barHeight = () => Math.max(0, (parseFloat(document.documentElement.style.scrollPaddingTop) || 0) - barGap);

/**
 * Keeps the tools directly under the page's bar of actions while the text
 * scrolls past. An iPhone with its keyboard open moves the visible screen and
 * not the page, so what it moved is added.
 */
export function useStayInView(tools: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const screen = window.visualViewport;
    const place = () => {
      // Only a phone's keyboard, not a page that was made larger with two fingers.
      const moved = screen && screen.scale === 1 ? screen.offsetTop : 0;
      tools.current?.style.setProperty("top", `${barHeight() + moved}px`);
    };
    place();
    const watcher = new MutationObserver(place);
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    screen?.addEventListener("resize", place);
    screen?.addEventListener("scroll", place);
    return () => {
      watcher.disconnect();
      screen?.removeEventListener("resize", place);
      screen?.removeEventListener("scroll", place);
    };
  }, [tools]);
}

/**
 * How far from the edges of the screen the line being typed stays, so that it
 * is never under the tools or the bar of actions. Read by the editor whenever
 * it scrolls, so the numbers are asked for then.
 */
export const roomAround = (textId: string) => ({
  get top() {
    const tools = document.querySelector<HTMLElement>(`[role=toolbar][aria-controls="${textId}"]`);
    const stuck = tools && getComputedStyle(tools).position === "sticky" ? tools.offsetHeight + (parseFloat(tools.style.top) || 0) : 0;
    return stuck + 16;
  },
  get bottom() {
    return (parseFloat(document.documentElement.style.scrollPaddingBottom) || 0) + 16;
  },
  left: 0,
  right: 0,
});

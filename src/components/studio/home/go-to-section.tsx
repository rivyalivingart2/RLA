"use client";

import { useEffect, useRef } from "react";

/**
 * Scrolls to the section that the address names, as in `#section-journal`.
 * The preview arrives after the rest of its page, so when the browser looks
 * for the section itself it is not there yet. Draw this after the sections:
 * then they, and the room the bar at the top needs, are there when it runs.
 */
export function GoToSection() {
  const gone = useRef(false);
  useEffect(() => {
    // Once. Whoever comes back to the preview finds it where they left it.
    if (gone.current) return;
    gone.current = true;
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);
  return null;
}

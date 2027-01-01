"use client";

import type { ComponentProps } from "react";

/**
 * An upload that a page fetches ahead of everything else. It is drawn by a
 * part of the browser's own code for one reason: what the server draws goes
 * along when a link to the page is fetched in advance, and the browser then
 * loads such a picture at once. Every page with the link would pay for it.
 */
export function FirstPicture({ alt, ...picture }: ComponentProps<"img">) {
  // eslint-disable-next-line @next/next/no-img-element -- the ready copies are offered as they are
  return <img {...picture} alt={alt} />;
}

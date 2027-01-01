"use client";

import { useSyncExternalStore } from "react";
import type { WritingPicture } from "./picture-view";

/*
 * The library pictures chosen since the page was opened. The page learns of
 * them only when the draft is saved. Shared by all writing areas, so a picture
 * copied from the English text into the Hindi one is known there too.
 */
let chosen: Record<string, WritingPicture> = {};
const none: Record<string, WritingPicture> = {};
const listeners = new Set<() => void>();

export function rememberPicture(id: string, picture: WritingPicture): void {
  chosen = { ...chosen, [id]: picture };
  for (const tell of listeners) tell();
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};
export const useChosenPictures = () =>
  useSyncExternalStore(
    subscribe,
    () => chosen,
    () => none,
  );

"use client";

import { useSyncExternalStore } from "react";

/**
 * Saved pieces: a list of product references kept in the visitor's own
 * browser. No account, nothing sent to the server.
 */
const KEY = "rla_saved";
const EVENT = "rla-saved-change";
const NONE: string[] = [];
let cache: { raw: string | null; ids: string[] } = { raw: null, ids: NONE };

function read(): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return NONE; // storage is blocked (private mode): saving is simply unavailable
  }
  if (raw === cache.raw) return cache.ids;
  let ids: string[] = NONE;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) ids = parsed.filter((item): item is string => typeof item === "string").slice(0, 200);
  } catch {
    ids = NONE;
  }
  cache = { raw, ids };
  return ids;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // another tab saved or removed a piece
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Saves a piece, or removes it if it is already saved. Returns false when the browser refuses to store it. */
export function toggleSaved(id: string): boolean {
  const ids = read();
  const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVENT));
  return true;
}

/** The saved product references, newest last. Empty on the server and until the page has loaded. */
export function useSaved(): string[] {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether this visitor wants Instagram's posts to load by themselves. It is
 * kept in the visitor's own browser, and only after they press "Always show
 * Instagram posts". Nothing is sent to the server.
 */
const KEY = "rla_instagram";
const ALWAYS = "always";
const EVENT = "rla-instagram-change";
/** Where the browser keeps nothing (private mode), the choice holds until the page is left. */
let unkept = false;

function read(): boolean {
  try {
    return unkept || window.localStorage.getItem(KEY) === ALWAYS;
  } catch {
    return unkept;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // another tab changed it
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Keeps the choice, or takes it back: then nothing of it is left in the browser. */
export function alwaysShowInstagram(always: boolean) {
  unkept = false;
  try {
    if (always) window.localStorage.setItem(KEY, ALWAYS);
    else window.localStorage.removeItem(KEY);
  } catch {
    unkept = always;
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The choice of this visitor. False on the server and until the page has loaded, so a page that only loads asks Instagram for nothing. */
export const useAlwaysInstagram = (): boolean => useSyncExternalStore(subscribe, read, () => false);

/**
 * Instagram posts and reels on the website: which addresses may be added, and
 * how each is written. Nothing here, and nothing else on the server, ever
 * asks Instagram for anything: whether a post is there is seen by opening it.
 * No server imports, so the form in the browser checks with the same rules.
 */

import type { PrivacySentence } from "../content/privacy";

export type InstagramKind = "post" | "reel";
/** A post by its two parts. `code` is Instagram's own short name for it. */
export type InstagramLink = { kind: InstagramKind; code: string };

/** A post as the website shows it. */
export type InstagramPost = InstagramLink & {
  id: string;
  /** Its page on Instagram, for a link. */
  href: string;
  /** What its frame loads, and only once the visitor has asked for it: see `embedAddress`. */
  embed: string;
};

const hosts: readonly string[] = ["instagram.com", "www.instagram.com", "m.instagram.com"];
/** What stands before the code. Instagram writes a reel in two ways, and opens the older /tv/ at the place of a post. */
const kinds: Readonly<Record<string, InstagramKind>> = { p: "post", tv: "post", reel: "reel", reels: "reel" };
/** Letters, numbers, hyphens and underscores. Most codes have 11, those of private accounts more. */
const codePattern = /^[A-Za-z0-9_-]{5,64}$/;
/** An account name, which may stand in front: instagram.com/a.name/p/... */
const namePattern = /^[A-Za-z0-9._]{1,30}$/;

/** The longest text that is looked at. */
export const longestAddress = 2000;

export const addressHelp = "Paste the address of one post or reel, such as https://www.instagram.com/p/ followed by its code.";
/** Why an address was not taken, in words for the owner. */
export const addressRefusals = {
  empty: addressHelp,
  notInstagram: `This is not an address on instagram.com. ${addressHelp}`,
  share: "This is a share link, which does not say which post it is. Open it in a browser, then copy the address from the address bar.",
  notPost: `This is an address on Instagram, but not of one post or reel. ${addressHelp}`,
} as const;
export type AddressRefusal = keyof typeof addressRefusals;

/**
 * The post behind an address as it was pasted: with or without https:// and
 * www, with what follows a question mark, with an account name in front.
 * Anything else is refused with the reason, above all an address that only
 * looks like Instagram's. Only the kind and the code are ever kept, so nothing
 * else of what was pasted reaches the website.
 */
export function instagramLink(pasted: string): InstagramLink | AddressRefusal {
  const text = pasted.trim();
  if (!text) return "empty";
  if (text.length > longestAddress) return "notInstagram";
  // "instagram.com/p/..." without https:// in front is how a phone often shows it.
  const address = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  const url = URL.canParse(address) ? new URL(address) : null;
  const isInstagram = url !== null && (url.protocol === "https:" || url.protocol === "http:") && hosts.includes(url.hostname) && !url.port && !url.username && !url.password;
  if (!isInstagram) return "notInstagram";

  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "share") return "share";
  const [place = "", code = ""] = parts.length === 3 && namePattern.test(parts[0]) ? parts.slice(1) : parts.length === 2 ? parts : [];
  const kind = Object.hasOwn(kinds, place) ? kinds[place] : undefined;
  return kind && codePattern.test(code) ? { kind, code } : "notPost";
}

/** The one way an address is written: in the database and in links. */
export const instagramAddress = ({ kind, code }: InstagramLink) => `https://www.instagram.com/${kind === "reel" ? "reel" : "p"}/${code}/`;

/** Both addresses a code can have: the same reel opens under /p/ as well, so it counts as the same post. */
export const addressesOf = ({ code }: InstagramLink): string[] => [instagramAddress({ kind: "post", code }), instagramAddress({ kind: "reel", code })];

/**
 * What the frame of a post loads. The same for a post and a reel. It sets
 * cookies and tells Instagram the visitor's address, so nothing may load it
 * before the visitor has asked for it.
 */
export const embedAddress = ({ code }: Pick<InstagramLink, "code">) => `https://www.instagram.com/p/${code}/embed/`;

/**
 * What the privacy page has to say before a post is shown, ready to be copied
 * (`missingInPrivacy` in studio.ts). The same words stand in the text that a
 * new database starts with, db/seed/content/pages.json. The two buttons are
 * called as they are on the website.
 */
export const privacySentences: readonly PrivacySentence[] = [
  {
    heading: "Service protection",
    text: "The home page can show posts from Instagram. Nothing is loaded from Instagram until you press Show this post or Always show Instagram posts. Instagram (Meta) then receives your network address and may set its own cookies under its own privacy terms.",
  },
  { heading: "Cookies and browser storage", text: "If you choose Always show Instagram posts, that choice is kept only in your own browser until you change it or clear your browser data." },
];

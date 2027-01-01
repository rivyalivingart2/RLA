/**
 * The announcement: one line above the header of every public page, written by
 * the owner on the Settings screen. Nothing here needs the server.
 */
import { z } from "zod";
import type { LocalizedText } from "@/db/schema";
import { localePath, type Locale } from "@/i18n/config";
import { linkFrom } from "../content/rich-doc";
import { localizedSchema, textSchema } from "../products/doc";

export type Announcement = {
  text: LocalizedText;
  /** A page of this site, without its language ("/shop"), or a web address that starts with https://. Empty for none. */
  link: string;
  active: boolean;
};

/** The longest announcement in one language, and the longest link. Change a limit here and nowhere else. */
export const announcementLimits = { text: 140, link: 300 } as const;

const linkRule = "Use a page of this website, such as /shop, or a link that starts with https://.";

/** What the owner may save. `ownSite` is the website's own address: a link to one of its pages is kept as a path, so visitors stay in their language. */
export const announcementSchema = (ownSite: string) =>
  z
    .object({
      text: localizedSchema(announcementLimits.text, "The announcement"),
      link: textSchema()
        .max(announcementLimits.link, `The link may be up to ${announcementLimits.link} characters.`)
        .transform((typed, context) => {
          const link = typed && linkFrom(typed, [ownSite]);
          if (link === "" || (link && (link.startsWith("https://") || (link.startsWith("/") && !/^\/studio(?![\w-])/.test(link))))) return link;
          context.addIssue({ code: "custom", message: linkRule });
          return z.NEVER;
        }),
      active: z.boolean(),
    })
    .refine(({ text, active }) => text.en || !(active || text.hi || text.gu), "Write the announcement in English.");

/** An announcement ready to be drawn. `locale` is the language of the text, which is English where there is no translation. */
export type ShownAnnouncement = { text: string; locale: Locale; link?: { href: string; /** True when it leaves this website. */ external: boolean } };

/** What a visitor sees in one language, or null when it is switched off or empty. */
export function announcementIn({ text, link, active }: Announcement, locale: Locale): ShownAnnouncement | null {
  if (!active || !text.en) return null;
  const own = text[locale];
  const external = !link.startsWith("/");
  return { text: own || text.en, locale: own ? locale : "en", ...(link ? { link: { href: external ? link : localePath(locale, link), external } } : {}) };
}

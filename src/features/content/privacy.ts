import type { Db } from "@/db/client";
import type { Staff } from "@/features/staff/store";
import { getStudioRecord } from "./records";
import { plainText } from "./rich-doc";

/** A sentence the privacy page needs, and the heading of the page it belongs under. `instead`: it takes the place of the paragraph that begins with the same words. */
export type PrivacySentence = { heading: string; text: string; instead?: boolean };

/**
 * Whether the privacy page still says nothing of something the website does:
 * `word` is what it would have to name. It looks at the English text, as it is
 * published, or else as it is being written. The answer is null when the word
 * is there, or when there is no such page; otherwise `pageId`, by which
 * Studio opens the page's editor: /studio/pages/page/<pageId>. Every signed-in
 * staff member may know.
 */
export async function privacyLacks(db: Db, staff: Staff, word: string): Promise<{ pageId: string } | null> {
  const page = await getStudioRecord(db, staff, "page", "privacy");
  if (!page) return null;
  const { body } = page.status === "published" ? page.published : (page.draft?.doc ?? page.published);
  return plainText(body.en).toLowerCase().includes(word.toLowerCase()) ? null : { pageId: page.slug };
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { storableText } from "@/lib/text";

/*
 * What somebody types to find an order is often a customer's name or phone
 * number. The search has to stand in the address, so that the pages of the
 * list, the switch to the board and the browser's Back button keep it, but
 * addresses end up in the browser's history and in a host's log. So it stands
 * there sealed: only this server can read it, and only for the person who
 * typed it.
 */

const sealedWith = "aes-256-gcm";
const key = () => createHash("sha256").update(`order search:${process.env.SESSION_SECRET || process.env.DATABASE_URL}`).digest();

/** The search as it stands in the address (`q`). Empty when nothing was typed. */
export function sealSearch(typed: string, staffId: string): string {
  const text = storableText(typed).trim().slice(0, 100);
  if (!text) return "";
  const start = randomBytes(12);
  const cipher = createCipheriv(sealedWith, key(), start).setAAD(Buffer.from(staffId));
  const sealed = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([start, cipher.getAuthTag(), sealed]).toString("base64url");
}

/** What was typed. Empty when the address holds anything else: one that was typed by hand, somebody else's, or one from before the secret was changed. */
export function openSearch(sealed: string, staffId: string): string {
  const bytes = Buffer.from(sealed, "base64url");
  if (bytes.length <= 28) return "";
  try {
    const cipher = createDecipheriv(sealedWith, key(), bytes.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(staffId)).setAuthTag(bytes.subarray(12, 28));
    return cipher.update(bytes.subarray(28), undefined, "utf8") + cipher.final("utf8");
  } catch {
    return "";
  }
}

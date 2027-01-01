import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getStudioRecord, recordById, type StatusKind, type StudioRecord } from "@/features/content/records";
import { isUuid } from "@/features/products/doc";
import { getDictionary } from "@/i18n/dictionaries";
import type { Staff } from "@/lib/auth/session";
import { footerNav, siteNav } from "@/lib/site-config";
import { editorHref } from "./content-doc";

/** An address part as the website writes it. Anything else cannot be a record, so the database is not asked. */
const mayBeAddress = (part: string) => /^[a-z0-9-]{1,200}$/.test(part);

/**
 * The record behind the last part of its address in Studio. Studio opens all
 * but pages by their id, as it does products. Their address on the website
 * may change while the editor is open: it does when a new article is published
 * for the first time under another address, which leaves nothing behind that
 * the old one could be found by. An address of the website works as well, also an
 * older one of an article or a creation: it leads on to the id. `after` is what follows in the
 * address, such as /preview. Answers "not found" when there is none.
 */
export async function openRecord<K extends Exclude<StatusKind, "page">>(staff: Staff, kind: K, part: string, after = ""): Promise<StudioRecord<K>> {
  const db = getDb();
  if (isUuid(part)) return (await recordById(db, staff, kind, part)) ?? notFound();
  const record = mayBeAddress(part) ? await getStudioRecord(db, staff, kind, part) : undefined;
  if (!record) notFound();
  redirect(`${editorHref(kind, record)}${after}`);
}

/** What the website's menu calls a page, such as Our story. A policy has no name of its own there. */
export function menuName(slug: string): string | undefined {
  const entry = [...siteNav, ...footerNav].find((item) => item.page === slug);
  return entry && getDictionary("en").nav[entry.key];
}

/** The page or policy with this address, which never changes. Answers "not found" when there is none. */
export async function openPage(staff: Staff, slug: string): Promise<StudioRecord<"page"> & { pageKind: "info" | "policy" }> {
  const record = mayBeAddress(slug) ? await getStudioRecord(getDb(), staff, "page", slug) : undefined;
  if (!record) notFound();
  return { ...record, pageKind: record.pageKind ?? "info" };
}

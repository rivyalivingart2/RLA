import { Notice } from "@/components/ui/notice";
import { getText } from "@/i18n/server";

/** Marks a page that the owner has not approved yet. Drafts are only ever seen while the site is private. */
export async function DraftNotice({ status, className }: { status: string; className?: string }) {
  if (status !== "draft") return null;
  const { t } = await getText();
  return (
    <Notice tone="info" title={t.content.draftTitle} className={className}>
      {t.content.draftBody}
    </Notice>
  );
}

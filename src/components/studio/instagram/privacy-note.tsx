import Link from "next/link";
import { CopyButton } from "@/components/site/copy-button";
import { editorHref } from "@/components/studio/content/content-doc";
import { noticeLink } from "@/components/studio/notice-link";

type PrivacyNoteProps = {
  /** The privacy page, as its editor's address names it. */
  pageId: string;
  /** What the page should say, each with the heading of the page it belongs under. `instead`: it takes the place of the paragraph that begins with the same words. */
  sentences: readonly { heading: string; text: string; instead?: boolean }[];
  /** What the page lacks, in one sentence. */
  missing?: string;
};

/**
 * A quiet note while the privacy page does not name something the website
 * does, with the sentences ready to be copied and the way to the page's
 * editor. It stops nothing, and is gone once the page says it.
 */
export function PrivacyNote({ pageId, sentences, missing = "The privacy page does not say this yet." }: PrivacyNoteProps) {
  return (
    <section aria-labelledby="privacy-note" className="card mb-8 max-w-4xl p-4">
      <h2 id="privacy-note" className="type-studio-heading">
        {missing}
      </h2>
      <p className="mt-1 max-w-(--container-text) text-muted">{sentences.length === 1 ? "Visitors should be able to read it there. Copy this into the page, then publish it." : "Visitors should be able to read it there. Copy these sentences into the page, then publish it."}</p>
      <ul role="list" className="mt-3">
        {sentences.map(({ heading, text, instead }) => (
          <li key={text} className="flex flex-wrap items-start gap-x-6 gap-y-2 border-t border-line py-3">
            <div className="min-w-0 flex-1 basis-72">
              <p className="type-caption">
                Under &quot;{heading}&quot;{instead ? ", in place of the paragraph that begins with the same words" : ""}
              </p>
              <p className="max-w-(--container-text)">{text}</p>
            </div>
            <CopyButton text={text} label="Copy" copiedLabel="Copied" about={`the sentence for "${heading}"`} size="sm" className="min-h-11" />
          </li>
        ))}
      </ul>
      <Link href={editorHref("page", { id: pageId, slug: pageId })} className={noticeLink}>
        Open the privacy page in the editor
      </Link>
    </section>
  );
}

"use client";

import { ChevronRight } from "lucide-react";
import { useCallback } from "react";
import { Section } from "@/components/studio/editor/editor-parts";
import { LanguageTabs } from "@/components/studio/editor/language-tabs";
import { usePicturePicker } from "@/components/studio/media/media-picker";
import { WritingArea } from "@/components/studio/writing/writing-area";
import type { LocalizedBody } from "@/features/content/docs";
import { emptyDoc, isEmptyDoc, plainText } from "@/features/content/rich-doc";
import type { DocPictures, RichDoc } from "@/features/content/types";
import type { Locale } from "@/i18n/config";
import { textProblem, textStates } from "./content-doc";

type TextSectionProps = {
  /** The id of the part's heading. */
  id: string;
  /** Whose text it is, in a word: page, article. */
  what: string;
  /** What else to know of it, added to the line under the heading. */
  note?: string;
  body: LocalizedBody;
  /** Changes the document. In the form that takes the page as it is now, because a text reports what was typed a moment later. */
  set: (patch: (now: { body: LocalizedBody }) => { body: LocalizedBody }) => void;
  /** The problems to point out at their fields. */
  shown: string[];
  /** The library pictures the saved texts use. */
  pictures: DocPictures;
  staffId: string;
};

/** The long text, in a writing area for each language. */
export function TextSection({ id, what, note, body, set, shown, pictures, staffId }: TextSectionProps) {
  const [pick, pickerWindow] = usePicturePicker({ staffId, what });
  const change = useCallback((lang: Locale, doc: RichDoc) => set((now) => ({ body: { ...now.body, [lang]: doc } })), [set]);

  return (
    <Section id={id} title="Text" note={["English is needed before publishing. Hindi and Gujarati may follow later.", note].filter(Boolean).join(" ")}>
      <LanguageTabs label={`Text of the ${what}`} states={textStates(body, shown)}>
        {(lang, name) => (
          <>
            {lang !== "en" && !isEmptyDoc(body.en) ? <EnglishText doc={body.en} /> : null}
            <WritingArea
              label={`Text in ${name}`}
              lang={lang}
              value={body[lang] ?? emptyDoc}
              onChange={(doc) => change(lang, doc)}
              problem={textProblem(shown, lang)}
              pictures={pictures}
              pickPicture={pick}
            />
          </>
        )}
      </LanguageTabs>
      {pickerWindow}
    </Section>
  );
}

/** The English words, to read while the text is written in another language. */
function EnglishText({ doc }: { doc: RichDoc }) {
  return (
    <details className="group rounded-(--radius-card) border border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-(--radius-card) px-3 text-(length:--text-small) font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-accent transition-transform duration-(--duration-micro) group-open:rotate-90" />
        Show the English text
      </summary>
      {/* It scrolls in a box of its own, so the text being written stays near. */}
      <div tabIndex={0} role="region" aria-label="The English text" className="max-h-80 overflow-y-auto border-t border-line p-3 leading-relaxed whitespace-pre-line text-muted wrap-anywhere">
        {plainText(doc)}
      </div>
    </details>
  );
}

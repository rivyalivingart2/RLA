"use client";

/*
 * The writing area of Studio: a long text with headings, lists, quotes, links
 * and pictures of the library, in one language.
 *
 *   const [pick, pickerWindow] = usePicturePicker({ staffId, what: "article" });
 *   <LanguageTabs label="Text of the article" states={states}>
 *     {(lang, name) => (
 *       <WritingArea
 *         label={`Text in ${name}`} lang={lang} pictures={pictures} pickPicture={pick} problem={problems[lang]}
 *         value={work.body[lang] ?? emptyDoc}
 *         onChange={(doc) => set((before) => ({ body: { ...before.body, [lang]: doc } }))}
 *       />
 *     )}
 *   </LanguageTabs>
 *   {pickerWindow}
 *
 * The page owns the text. The area tells it what was typed: the first letter at
 * once, so the page knows that something is unsaved, then a few times a second
 * at most, and always before a press, a key command or a change of field, so a
 * save straight after typing has the last letters. Hand back what it gave, as
 * it is. A `value` that says something else (a discarded draft, another
 * version) takes the place of the text, and what was typed before it can then
 * not be brought back with Undo, on purpose. Each area has an Undo of its own:
 * `LanguageTabs` keeps one for each language, so none brings English words into
 * the Hindi text. An area that is given another `lang` starts afresh.
 *
 * The editor itself (Tiptap) is large, so it is loaded only where an area is
 * drawn, and the page's other fields do not wait for it. Until then the words
 * can be read here.
 */
import dynamic from "next/dynamic";
import { Suspense, useId } from "react";
import type { StudioMedia } from "@/features/media/studio";
import type { RichDoc } from "@/features/content/types";
import type { Locale } from "@/i18n/config";
import { AreaFrame, WaitingText } from "./area-frame";
import type { WritingPicture } from "./picture-view";

export type WritingAreaProps = {
  /** The name of the text, shown above it: "Text in Hindi". */
  label: string;
  /** The language that is written in it. */
  lang: Locale;
  /** The text. `emptyDoc` when nothing is written yet. */
  value: RichDoc;
  onChange: (doc: RichDoc) => void;
  /** What is wrong with the text. That it is too long is said by the area itself. */
  problem?: string;
  /** The id of something on the page that explains the text. */
  describedBy?: string;
  /** The library pictures the saved text uses, by their id. Pictures chosen since are known to the area. */
  pictures: Record<string, WritingPicture>;
  /** Opens the library to choose one picture, as `usePicturePicker` does. */
  pickPicture: (used: string[], onPicked: (picture: StudioMedia) => void) => void;
};

const Area = dynamic(() => import("./area").then((file) => file.Area));

export function WritingArea(props: WritingAreaProps) {
  const id = useId();
  return (
    <Suspense
      fallback={
        <AreaFrame id={id} label={props.label}>
          {/* The room of the tools: two rows on a phone. */}
          <div className="h-22 rounded-t-(--radius-field) border-b border-line bg-surface-raised sm:h-11" />
          <WaitingText doc={props.value} lang={props.lang} />
        </AreaFrame>
      }
    >
      <Area key={props.lang} {...props} />
    </Suspense>
  );
}

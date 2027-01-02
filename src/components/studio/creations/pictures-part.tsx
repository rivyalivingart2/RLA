"use client";

import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Hint, Section } from "@/components/studio/editor/editor-parts";
import { Thumb } from "@/components/studio/editor/thumb";
import { counted } from "@/components/studio/format";
import { MediaPicker } from "@/components/studio/media/media-picker";
import { shows } from "@/components/studio/media/words";
import { putIn, RemoveButton, RemovedNote, useRemoved } from "@/components/studio/products/editor/list-parts";
import { Sortable } from "@/components/studio/sortable";
import { creationLimits } from "@/features/creations/doc";
import type { CreationPicture, CreationPictures } from "@/features/creations/types";
import type { StudioMedia } from "@/features/media/studio";
import { asCreationPicture, asThumb, onlyRealPieces, problemsOfList, problemsOfPicture } from "./creation-doc";

type PicturesPartProps = {
  /** The id of the part's heading. */
  id: string;
  /** The library ids, in the order visitors see them. */
  value: string[];
  onChange: (ids: string[]) => void;
  /** What is known of them, by their id. */
  library: CreationPictures;
  /** Told of the pictures the page has to remember: those just chosen, and one that is taken out, which the next save takes out of what the page is given. */
  onKnown: (pictures: CreationPicture[]) => void;
  /** The problems to point out at their rows. */
  shown: string[];
  /** The person who is logged in. */
  staffId: string;
};

const idOf = (id: string) => id;

/**
 * The photographs and films of a creation, in the order visitors see them.
 * Their words are kept in the library, so a row only shows them, with the way
 * there. "Add pictures or films" opens the library.
 */
export const PicturesPart = memo(function PicturesPart({ id, value, onChange, library, onKnown, shown, staffId }: PicturesPartProps) {
  const { removed, back, remember, takeBack, undoButton } = useRemoved<string>();
  const [note, setNote] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const lookedUp = useLookedUp();

  /** What a picture is called on its buttons and in what a screen reader hears. */
  const nameOf = (mediaId: string, index: number) => {
    const alt = library[mediaId]?.alt.en.trim();
    const kind = library[mediaId]?.film ? "film" : "picture";
    return alt ? `the ${kind} "${alt.length > 60 ? `${alt.slice(0, 57)}…` : alt}"` : `${kind} ${index + 1}`;
  };
  const add = (chosen: StudioMedia[]) => {
    onKnown(chosen.map(asCreationPicture));
    onChange([...value, ...chosen.map((item) => item.id)]);
    setNote(`${counted(chosen.length, "picture or film is", "pictures and films are")} added at the end of the list.`);
  };
  const remove = (index: number) => {
    const item = library[value[index]];
    if (item) onKnown([item]);
    onChange(value.filter((_, place) => place !== index));
    remember(value[index], index, nameOf(value[index], index));
    setNote("");
  };
  const undo = () => {
    const last = takeBack();
    if (!last) return;
    // It may have been added again in the window meanwhile.
    if (!value.includes(last.item)) onChange(putIn(value, last.index, last.item));
    requestAnimationFrame(() => addButton.current?.focus());
  };

  return (
    <Section id={id} title="Pictures" note="Real photographs and films of this piece. The first one stands for it in the gallery and on the home page. Each keeps its description and its caption in the library, also when the creation is deleted, so write no customer's name there.">
      {problemsOfList(shown).map((problem) => (
        <Hint key={problem} tone="error">
          {problem}
        </Hint>
      ))}
      {value.length > 0 ? (
        <Sortable items={value} idOf={idOf} nameOf={nameOf} onReorder={onChange} label="Pictures and films, in the order visitors see them" className="flex flex-col gap-3">
          {(mediaId, index, controls) => (
            <Row
              mediaId={mediaId}
              index={index}
              item={library[mediaId]}
              problems={problemsOfPicture(shown, index)}
              onLookUp={lookedUp}
              buttons={
                <>
                  {controls}
                  <RemoveButton name={nameOf(mediaId, index)} onClick={() => remove(index)} />
                </>
              }
            />
          )}
        </Sortable>
      ) : (
        <Hint>No picture yet. One real photograph of the finished piece is enough to publish it.</Hint>
      )}
      <p role="status" className={note ? "text-(length:--text-small) text-muted" : "sr-only"}>
        {note}
      </p>
      <RemovedNote removed={removed} back={back} onUndo={undo} buttonRef={undoButton} />
      {value.length < creationLimits.pictures ? (
        <MediaPicker staffId={staffId} what="creation" used={value} most={creationLimits.pictures} films onlyReal={onlyRealPieces} onAdd={add} buttonRef={addButton} />
      ) : (
        <Hint>A creation may have up to {creationLimits.pictures} pictures and films.</Hint>
      )}
    </Section>
  );
});

/**
 * What is wrong with a picture is often put right in the library, in another
 * tab. Coming back from there, the page reads again what the library says. What
 * is typed here stays. Call the result when a link into the library is pressed.
 */
function useLookedUp(): () => void {
  const router = useRouter();
  const away = useRef(false);
  useEffect(() => {
    const onBack = () => {
      if (document.visibilityState !== "visible" || !away.current) return;
      away.current = false;
      router.refresh();
    };
    document.addEventListener("visibilitychange", onBack);
    return () => document.removeEventListener("visibilitychange", onBack);
  }, [router]);
  return useCallback(() => {
    away.current = true;
  }, []);
}

type RowProps = { mediaId: string; index: number; item: CreationPicture | undefined; problems: string[]; buttons: ReactNode; onLookUp: () => void };

/** One photograph or film: its place, what it looks like, its description and what is wrong with it. The buttons have a line of their own on a phone. */
function Row({ mediaId, index, item, problems, buttons, onLookUp }: RowProps) {
  const title = useId();
  const alt = item?.alt.en.trim();
  const caption = item?.caption?.en.trim();
  return (
    <div role="group" aria-labelledby={title} className="card flex flex-wrap items-start gap-3 p-3">
      <Thumb picture={item && asThumb(item)} film={Boolean(item?.film)} sizes="96px" className="size-20 sm:size-24" />
      <div className="min-w-0 flex-1 basis-40">
        <p id={title} className="font-semibold">
          Picture {index + 1}
          {index === 0 ? <span className="font-normal text-muted">, the main picture</span> : null}
        </p>
        {alt ? <p className="line-clamp-2 text-(length:--text-small) leading-snug wrap-anywhere">{alt}</p> : null}
        {item?.film ? <p className="type-caption">{shows("video", item.visualization)}</p> : null}
        {caption ? <p className="type-caption line-clamp-2 wrap-anywhere">Caption: {caption}</p> : null}
        {problems.length > 0 ? (
          problems.map((problem) => (
            <Hint key={problem} tone="error" className="mt-1">
              {problem}
            </Hint>
          ))
        ) : item ? null : (
          <Hint tone="warning">This is no longer in the library. Take it out.</Hint>
        )}
        {item ? (
          <a href={`/studio/media/${mediaId}`} target="_blank" rel="noopener" onClick={onLookUp} className="inline-flex min-h-11 items-center text-(length:--text-small) text-accent-strong underline decoration-line-strong underline-offset-4 hover:decoration-current">
            Open in the library
            <span className="sr-only">, picture {index + 1} (opens in a new tab)</span>
          </a>
        ) : null}
      </div>
      <div className="flex items-center gap-x-2 max-sm:basis-full max-sm:justify-end">{buttons}</div>
    </div>
  );
}

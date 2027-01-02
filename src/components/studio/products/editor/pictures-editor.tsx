"use client";

import { memo, useId, useRef, useState, type ReactNode } from "react";
import { Hint, Section } from "@/components/studio/editor/editor-parts";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { Thumb, type EditorPicture } from "@/components/studio/editor/thumb";
import { counted } from "@/components/studio/format";
import { MediaPicker } from "@/components/studio/media/media-picker";
import { realOnProduct, shows } from "@/components/studio/media/words";
import { Sortable } from "@/components/studio/sortable";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import type { LocalizedText } from "@/db/schema";
import type { StudioMedia } from "@/features/media/studio";
import { describedTwice, docLimits } from "@/features/products/doc";
import { newUid, problemsOfRow, type PictureRow } from "./editor-doc";
import { putIn, RemoveButton, RemovedNote, useRemoved } from "./list-parts";

type PicturesEditorProps = {
  /** The id of the part's heading. */
  id: string;
  images: PictureRow[];
  onChange: (images: PictureRow[]) => void;
  /** The problems to point out at their fields, in the words of the checklist. */
  shown: string[];
  /** The library pictures the saved product uses, by their id. */
  pictures: Record<string, EditorPicture>;
  /** The person who is logged in. */
  staffId: string;
};

/** What a picture is called on its buttons and in what a screen reader hears: its description, cut short, or its place. */
function nameOf(image: PictureRow, index: number): string {
  const alt = image.alt.en.trim();
  if (!alt) return `picture ${index + 1}`;
  return `the picture "${alt.length > 60 ? `${alt.slice(0, 57)}…` : alt}"`;
}

/** Problems that are about the list as a whole. */
const listProblems = ["Add at least one picture.", "Only one picture can be the room scene.", "The same picture is in the list twice. Remove one."];

/**
 * The fifth part: the product's pictures in the order visitors see them. Each
 * has a description, which is required, and is either a gallery picture or
 * the one room scene. "Add pictures" opens the library. Drawn again only
 * when the pictures or what is said about them change.
 */
export const PicturesEditor = memo(function PicturesEditor({ id, images, onChange, shown, pictures, staffId }: PicturesEditorProps) {
  const { removed, back, remember, takeBack, undoButton } = useRemoved<PictureRow>();
  /**
   * What is known of pictures the page was not given: those picked from the
   * library since it was loaded, which it learns of when the draft is saved,
   * and those removed, which a save takes out of what it is given.
   */
  const [picked, setPicked] = useState<Record<string, EditorPicture>>({});
  const [note, setNote] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const room = docLimits.images - images.length;

  const change = (index: number, patch: Partial<PictureRow>) => onChange(images.map((image, place) => (place === index ? { ...image, ...patch } : image)));

  /** A product has one room scene at most, so choosing it for a picture takes it from the picture that had it. */
  const setRole = (index: number, role: PictureRow["role"]) => {
    const had = role === "scene" ? images.findIndex((image, place) => place !== index && image.role === "scene") : -1;
    onChange(images.map((image, place) => (place === index ? { ...image, role } : role === "scene" && image.role === "scene" ? { ...image, role: "gallery" } : image)));
    setNote(had >= 0 ? `Picture ${index + 1} is the room scene now, so picture ${had + 1} is a gallery picture again.` : "");
  };

  const add = (chosen: StudioMedia[]) => {
    setPicked((before) => ({ ...before, ...Object.fromEntries(chosen.map((picture) => [picture.id, picture])) }));
    onChange([...images, ...chosen.map((picture): PictureRow => ({ uid: newUid(), mediaId: picture.id, role: "gallery", alt: picture.alt, libraryAlt: picture.alt }))]);
    setNote(`${counted(chosen.length, "picture", "pictures")} added at the end of the list. Check ${chosen.length === 1 ? "its description" : "their descriptions"}.`);
  };
  const remove = (index: number) => {
    const image = images[index];
    // "Put it back" may come after a save: the picture is then still in the library, but no longer among the page's own.
    const known = pictures[image.mediaId];
    if (known) setPicked((before) => ({ ...before, [image.mediaId]: known }));
    onChange(images.filter((_, place) => place !== index));
    remember(image, index, nameOf(image, index));
    setNote("");
  };
  const undo = () => {
    const last = takeBack();
    if (!last) return;
    onChange(putIn(images, last.index, last.item));
    requestAnimationFrame(() => addButton.current?.focus());
  };

  return (
    <Section
      id={id}
      title="Pictures"
      note="The first picture is the main one. A design visualization says so on the product's page. A real photograph here must show this piece as it was made: a picture of the workshop or of a customer belongs elsewhere. A description is kept with its picture in the library, so it changes wherever the picture is used."
    >
      {listProblems
        .filter((problem) => shown.includes(problem))
        .map((problem) => (
          <Hint key={problem} tone="warning">
            {problem}
          </Hint>
        ))}
      {images.length > 0 ? (
        <Sortable items={images} idOf={(image) => image.uid} nameOf={nameOf} onReorder={onChange} label="Pictures, in the order visitors see them" className="flex flex-col gap-3">
          {(image, index, controls) => (
            <PictureCard
              image={image}
              index={index}
              picture={picked[image.mediaId] ?? pictures[image.mediaId]}
              controls={controls}
              problems={problemsOfRow(shown, "Picture", index)}
              onChange={(patch) => change(index, patch)}
              onRole={(role) => setRole(index, role)}
              onRemove={() => remove(index)}
            />
          )}
        </Sortable>
      ) : (
        <Hint>This product has no pictures yet.</Hint>
      )}
      <p role="status" className={note ? "text-(length:--text-small) text-muted" : "sr-only"}>
        {note}
      </p>
      <RemovedNote removed={removed} back={back} onUndo={undo} buttonRef={undoButton} />
      {room > 0 ? <MediaPicker staffId={staffId} what="product" used={images.map((image) => image.mediaId)} most={docLimits.images} onAdd={add} buttonRef={addButton} /> : <Hint>A product may have up to {docLimits.images} pictures.</Hint>}
    </Section>
  );
});

type PictureCardProps = {
  image: PictureRow;
  index: number;
  picture: EditorPicture | undefined;
  /** The drag handle and the move buttons, from the sortable list. */
  controls: ReactNode;
  problems: string[];
  onChange: (patch: Partial<PictureRow>) => void;
  onRole: (role: PictureRow["role"]) => void;
  onRemove: () => void;
};

/** One picture: what it looks like, its description in three languages and where it is used. */
function PictureCard({ image, index, picture, controls, problems, onChange, onRole, onRemove }: PictureCardProps) {
  const title = useId();
  const gone = problems.find((problem) => problem.includes("no longer in the library"));
  return (
    <div role="group" aria-labelledby={title} tabIndex={-1} className="card p-4">
      <div className="flex items-start gap-3">
        <Thumb picture={picture} sizes="96px" className="size-20 sm:size-24" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <p id={title} className="mr-auto font-semibold">
              Picture {index + 1}
              {index === 0 ? <span className="font-normal text-muted">, the main picture</span> : null}
            </p>
            {/* Together, so that on a phone the four buttons move to the next line as one. */}
            <div className="flex items-center gap-x-2">
              {controls}
              <RemoveButton name={nameOf(image, index)} onClick={onRemove} />
            </div>
          </div>
          {picture ? (
            <p className="type-caption">
              {shows("image", picture.visualization)}
              {picture.visualization ? null : `. On it visitors read "${realOnProduct}".`}
            </p>
          ) : null}
          {picture && !picture.src ? <Hint tone="warning">This picture cannot be shown yet, so visitors will not see it.</Hint> : null}
          {gone || !picture ? <Hint tone="warning">{gone ?? "This picture is no longer in the library. Remove it from the product."}</Hint> : null}
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
          <TextField
            label="Description (alt text)"
            hint="Says what the picture shows, for people who cannot see it and for search engines."
            error={problems.find((problem) => problem.includes("needs a description"))}
            value={image.alt.en}
            onChange={(en) => onChange({ alt: { ...image.alt, en } })}
            max={docLimits.alt}
            rows={2}
            required
          />
          <Field label="Role" hint="A room scene shows the piece in a room. A product has one at most.">
            <Select value={image.role} onChange={(event) => onRole(event.target.value === "scene" ? "scene" : "gallery")}>
              <option value="gallery">Gallery</option>
              <option value="scene">Room scene</option>
            </Select>
          </Field>
        </div>
        <Translations items={[{ label: "Description", text: image.alt, onChange: (alt) => onChange({ alt }), max: docLimits.alt, rows: 2 }]} />
        {picture && describedTwice(image, picture.alt) ? <TwoDescriptions library={picture.alt} here={image.alt} onChoose={(alt) => onChange({ alt, libraryAlt: picture.alt })} /> : null}
      </div>
    </div>
  );
}

const languages = [
  ["en", "English"],
  ["hi", "Hindi"],
  ["gu", "Gujarati"],
] as const;

type TwoDescriptionsProps = {
  /** What the library says now, and what stands in this draft. */
  library: LocalizedText;
  here: LocalizedText;
  onChoose: (text: LocalizedText) => void;
};

/** The description was changed in this draft, and by someone else in the library. Publishing waits until one of the two is chosen. */
function TwoDescriptions({ library, here, onChoose }: TwoDescriptionsProps) {
  const field = useRef<HTMLDivElement>(null);
  const choose = (text: LocalizedText) => {
    // The button goes with the question. Keyboard focus moves on to the picture it was about.
    field.current?.closest<HTMLElement>("[role=group]")?.focus({ preventScroll: true });
    onChoose(text);
  };
  return (
    <div ref={field}>
      <Notice tone="warning" title="Someone changed this description in the library after this draft was written.">
        <p>Choose which one to keep before the product is published. The library now says:</p>
        <ul role="list" className="mt-1">
          {languages
            .filter(([language]) => (library[language] ?? "") !== (here[language] ?? ""))
            .map(([language, name]) => (
              <li key={language} className="wrap-anywhere">
                <span className="text-muted">{name}:</span> {library[language] ? <span lang={language}>{library[language]}</span> : "nothing"}
              </li>
            ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-3">
          <Button variant="outline" size="sm" className="min-h-11" onClick={() => choose(library)}>
            Use the library&apos;s
          </Button>
          <Button variant="outline" size="sm" className="min-h-11" onClick={() => choose(here)}>
            Keep the one in this draft
          </Button>
        </div>
      </Notice>
    </div>
  );
}

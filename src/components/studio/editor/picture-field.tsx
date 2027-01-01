"use client";

import { ImagePlus } from "lucide-react";
import { useId, useRef, useState } from "react";
import { usePicturePicker } from "@/components/studio/media/media-picker";
import { shows } from "@/components/studio/media/words";
import { Button } from "@/components/ui/button";
import { Hint } from "./editor-parts";
import type { StudioMedia } from "@/features/media/studio";
import { Thumb, type EditorPicture } from "./thumb";

type PictureFieldProps = {
  /** What the picture is: "Cover picture", "Wide picture". */
  label: string;
  hint?: string;
  error?: string;
  /** The library id of the picture, or null for none. */
  value: string | null;
  /** `picture` is what the library says of one that was just chosen. */
  onChange: (mediaId: string | null, picture?: StudioMedia) => void;
  /** What visitors see while there is none: "The article is listed without a picture." */
  empty: string;
  /** The library pictures the saved record uses, by their id. */
  pictures: Record<string, EditorPicture>;
  /** What the picture is for, in a word: article, section. */
  what: string;
  /** The person who is logged in. */
  staffId: string;
  /** For a place where a design visualization cannot stand: why, as a sentence. */
  onlyReal?: string;
};

/** One picture of the library: what it looks like, and the buttons to choose another or to take it away. */
export function PictureField({ label, hint, error, value, onChange, empty, pictures, what, staffId, onlyReal }: PictureFieldProps) {
  const id = useId();
  const chooseButton = useRef<HTMLButtonElement>(null);
  /** What is known of a picture chosen since the page was loaded, which the page learns of when the draft is saved. */
  const [picked, setPicked] = useState<Record<string, EditorPicture>>({});
  const [pick, pickerWindow] = usePicturePicker({ staffId, what, onlyReal });
  const picture = value === null ? undefined : (picked[value] ?? pictures[value]);

  const choose = () =>
    pick(value === null ? [] : [value], (chosen) => {
      setPicked((before) => ({ ...before, [chosen.id]: chosen }));
      onChange(chosen.id, chosen);
    });
  const remove = () => {
    // The button goes with the picture.
    chooseButton.current?.focus();
    onChange(null);
  };

  return (
    <div role="group" aria-labelledby={id} aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined} className="flex flex-col gap-2">
      <p id={id} className="text-(length:--text-small) font-semibold">
        {label}
      </p>
      {hint ? (
        <p id={`${id}-hint`} className="type-caption -mt-1">
          {hint}
        </p>
      ) : null}
      <div className="flex items-start gap-3">
        {value === null ? null : <Thumb picture={picture} sizes="128px" className="size-24 sm:size-32" />}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {value === null ? (
            <Hint>{empty}</Hint>
          ) : picture ? (
            <div>
              <p className="line-clamp-3 text-(length:--text-small) leading-snug wrap-anywhere">{picture.alt.en.trim() || "No description yet"}</p>
              {/* Where only a real photograph may stand, it need not be a photograph of a piece. */}
              {onlyReal && !picture.visualization ? null : <p className="type-caption">{shows("image", picture.visualization)}</p>}
              {picture.src ? null : <Hint tone="warning">This picture cannot be shown yet, so visitors will not see it.</Hint>}
            </div>
          ) : (
            <Hint tone="warning">This picture is no longer in the library. Choose another one, or remove it.</Hint>
          )}
          <div className="flex flex-wrap gap-2">
            <Button ref={chooseButton} variant="outline" size="sm" className="min-h-11" aria-haspopup="dialog" onClick={choose}>
              <ImagePlus aria-hidden="true" />
              {value === null ? "Choose a picture" : "Choose another"}
              <span className="sr-only">, {label}</span>
            </Button>
            {value === null ? null : (
              <Button variant="ghost" size="sm" className="min-h-11" onClick={remove}>
                Remove
                <span className="sr-only"> {label}</span>
              </Button>
            )}
          </div>
        </div>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-(length:--text-small) text-error">
          {error}
        </p>
      ) : null}
      {pickerWindow}
    </div>
  );
}

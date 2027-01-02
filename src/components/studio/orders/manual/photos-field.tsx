"use client";

import { ImagePlus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { photosTogether, photoTypes, shrinkPhoto } from "@/components/shrink-photo";
import { Button } from "@/components/ui/button";
import { manualLimits } from "@/features/orders/manual";

/** A photo that was added: made smaller already, with an address to show it from until it is sent. */
export type AddedPhoto = { file: Blob; name: string; shown: string };

/** Forgets the addresses of photos that are not shown any more. */
export const letGo = (photos: AddedPhoto[]) => photos.forEach((photo) => URL.revokeObjectURL(photo.shown));

type PhotosFieldProps = {
  photos: AddedPhoto[];
  onChange: (photos: AddedPhoto[]) => void;
  /** True while chosen photos are being made smaller. The form waits for them. */
  reading: boolean;
  onReading: (reading: boolean) => void;
};

/** Up to three reference photos, by the same rules as on the website. Each is made smaller as soon as it is added, so a large one from a phone's camera is no problem. */
export function PhotosField({ photos, onChange, reading, onReading }: PhotosFieldProps) {
  const id = useId();
  const [problem, setProblem] = useState<string>();
  const picker = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  const add = async (chosen: File[]) => {
    onReading(true);
    const next = [...photos];
    let wrong: string | undefined;
    for (const file of chosen) {
      if (next.length >= manualLimits.photos) {
        wrong = `Up to ${manualLimits.photos} photos. The others were left out.`;
        break;
      }
      if (!photoTypes.includes(file.type)) {
        wrong = `${file.name} is not a JPG, PNG or WebP picture. Choose another.`;
        continue;
      }
      const small = await shrinkPhoto(file);
      if (small.size > manualLimits.photoBytes) wrong = `${file.name} is larger than 3 MB. Choose a smaller picture.`;
      else if (next.reduce((sum, photo) => sum + photo.file.size, small.size) > photosTogether) wrong = `${file.name} was left out: together these photos are too large to send.`;
      else next.push({ file: small, name: file.name, shown: URL.createObjectURL(small) });
    }
    onChange(next);
    setProblem(wrong);
    onReading(false);
  };
  const remove = (photo: AddedPhoto) => {
    letGo([photo]);
    onChange(photos.filter((other) => other !== photo));
    setProblem(undefined);
    // The pressed button goes with its photo.
    requestAnimationFrame(() => addButton.current?.focus());
  };

  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <p id={id} className="text-(length:--text-small) font-semibold">
        Reference photos
      </p>
      <p className="type-caption -mt-1">Up to {manualLimits.photos} photos (JPG, PNG or WebP). Only Studio shows them.</p>
      {photos.length > 0 ? (
        <ul role="list" className="grid max-w-96 grid-cols-3 gap-3">
          {photos.map((photo, index) => (
            <li key={photo.shown}>
              {/* A file on this device, not yet sent. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.shown} alt={`Photo ${index + 1}, ${photo.name}`} className="aspect-square w-full rounded-(--radius-image) border border-line object-cover" />
              <Button variant="ghost" size="sm" className="min-h-11 w-full px-2" onClick={() => remove(photo)}>
                <X aria-hidden="true" />
                Remove
                <span className="sr-only"> photo {index + 1}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={picker}
        type="file"
        accept={photoTypes.join(",")}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])];
          // The same photo can be chosen again after it was removed.
          event.target.value = "";
          if (chosen.length > 0) void add(chosen);
        }}
      />
      {photos.length < manualLimits.photos ? (
        <Button ref={addButton} variant="outline" size="sm" className="min-h-11 self-start" aria-disabled={reading || undefined} onClick={reading ? undefined : () => picker.current?.click()}>
          <ImagePlus aria-hidden="true" />
          {reading ? "Adding…" : "Add photos"}
        </Button>
      ) : null}
      {problem ? (
        <p role="alert" className="text-(length:--text-small) text-error">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

"use client";

import { Check, Film, ImageIcon } from "lucide-react";
import Link from "next/link";
import { memo, useId } from "react";
import { FillPicture } from "@/components/studio/fill-picture";
import { fileSize } from "@/components/studio/format";
import { LoginLink } from "@/components/studio/login-link";
import { Button } from "@/components/ui/button";
import { Radio } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { uploadLimits } from "@/features/media/rules";
import { loginEnded } from "@/lib/auth/constants";
import { cn } from "@/lib/utils";
import { heldNews, missingIn, type UploadQueue, type UploadRow } from "./upload-queue";
import { shows, videosWait } from "./words";

type UploadItemProps = {
  row: UploadRow;
  queue: UploadQueue;
  /** Takes the file off the list, after a question when something was written about it. */
  onRemove: (key: string) => void;
  onAdd: (key: string) => void;
  /** As many files as one person may have waiting are on the server already, so the next have to wait for them. */
  crowded: boolean;
  /** Why it stopped, when the page knows better words than the server. */
  error?: string;
  /** What to say beside "Added", such as where the item is now. */
  note?: string;
  /** The address of the finished item. Left out where a link would lead away from unsaved work. */
  href?: string;
};

/**
 * One chosen file: how far it has come, what the person says about it, and the
 * buttons that help at this moment. Drawn again only when something about this
 * file changes: there may be many, and each letter typed changes the list.
 */
export const UploadItem = memo(function UploadItem({ row, queue, onRemove, onAdd, crowded, error = row.error, note, href }: UploadItemProps) {
  const id = useId();
  const film = row.kind === "video";

  if (row.phase === "added") {
    return (
      <li data-row={row.key} tabIndex={-1} className="flex min-h-12 items-start gap-3 border-t border-line py-3 first:border-t-0">
        <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4">
          <p className="min-w-0 wrap-anywhere">
            <span className="text-success">Added:</span> {row.item?.alt.en}
          </p>
          {note ? <p className="text-muted">{note}</p> : null}
          {href ? (
            <Link href={href} aria-label={`Open ${row.item?.alt.en}`} className="-my-3 inline-flex min-h-11 min-w-11 items-center font-medium text-accent-strong">
              <span className="link-underline">Open</span>
            </Link>
          ) : null}
        </div>
      </li>
    );
  }

  const refused = row.phase === "refused";
  const stopped = row.phase === "stopped";
  const adding = row.phase === "adding";
  const missing = row.asked ? missingIn(row) : {};

  const buttons = (
    <div className="flex flex-wrap items-center gap-3">
      {refused ? null : stopped ? (
        <Button size="sm" className="min-h-11" onClick={() => queue.again(row.key)}>
          Try again
        </Button>
      ) : (
        // It can always be pressed: what is missing is then said at the field. While it is being added it only keeps its place.
        // The second press of a double click on "Try again", which stood in the same place, is not meant for it.
        <Button size="sm" className="min-h-11" aria-disabled={adding || undefined} onClick={(event) => (event.detail > 1 ? undefined : onAdd(row.key))}>
          {adding ? "Adding…" : "Add to the library"}
        </Button>
      )}
      {adding ? null : (
        <Button variant={refused ? "outline" : "ghost"} size="sm" className="min-h-11" onClick={() => onRemove(row.key)}>
          Remove
        </Button>
      )}
    </div>
  );

  return (
    <li data-row={row.key} tabIndex={-1} className="border-t border-line py-5 first:border-t-0">
      <div role="group" aria-labelledby={`${id}-name`} className={cn("grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4", !refused && "md:grid-cols-[8rem_minmax(0,1fr)]")}>
        <Preview row={row} />
        <div className="min-w-0 md:max-w-(--container-text)">
          <p id={`${id}-name`} className="font-medium">
            <FileName name={row.name} />
          </p>
          {error && (refused || stopped) ? (
            <>
              <p className="mt-1 text-(length:--text-small) leading-normal text-error">{error}</p>
              {error === loginEnded ? <LoginLink className="text-(length:--text-small)" /> : null}
            </>
          ) : (
            <Progress row={row} crowded={crowded} />
          )}
          {refused ? <div className="mt-3">{buttons}</div> : null}
        </div>
        {refused ? null : (
          <div className="col-span-2 flex flex-col gap-4 md:col-span-1 md:col-start-2 md:max-w-(--container-text)">
            {film ? <p className="type-caption">Short films work best: under 10 MB. Each time someone plays it, it uses some of the website&apos;s monthly traffic. {videosWait}</p> : null}
            <Field label="Description" hint="Say what can be seen, for people who cannot see it: the piece, its colours, where it stands." error={missing.alt} required>
              <Textarea rows={2} value={row.alt} readOnly={adding} maxLength={uploadLimits.altMax} onChange={(event) => queue.edit(row.key, { alt: event.target.value })} />
            </Field>
            <Shows id={id} film={film} value={row.visualization} error={missing.visualization} onChange={(visualization) => queue.edit(row.key, { visualization })} />
            <div className="flex flex-col gap-2">
              {buttons}
              {row.wanted && !stopped && !adding ? <p className="type-caption">It will be added as soon as it has been sent.</p> : null}
              {row.held && !adding ? <p className="type-caption">It {heldNews}</p> : null}
              {film && row.unseen ? <p className="type-caption text-warning">This browser cannot show this film, so it has no still picture. Some visitors may not be able to play it either.</p> : null}
            </div>
          </div>
        )}
      </div>
    </li>
  );
});

/** What the file looks like, at a small size. Square, so that rows of any pictures line up. */
function Preview({ row }: { row: UploadRow }) {
  const Icon = row.kind === "video" ? Film : ImageIcon;
  return (
    <span className={cn("relative grid size-18 place-items-center self-start overflow-hidden rounded-(--radius-image) border border-line bg-surface", row.phase !== "refused" && "md:row-span-2 md:size-32")}>
      {row.preview ? <FillPicture src={row.preview} sizes="128px" /> : <Icon aria-hidden="true" className={cn("size-6 text-muted", row.phase === "checking" && "opacity-50")} />}
    </span>
  );
}

/** A file's name on one line. One too long for it is cut in the middle: names from a camera differ only at the end. */
function FileName({ name }: { name: string }) {
  const end = Array.from(name).slice(-12).join("");
  const start = name.slice(0, name.length - end.length);
  return (
    <>
      <span className="sr-only">{name}</span>
      <span aria-hidden="true" title={name} className="flex min-w-0">
        <span className="truncate">{start}</span>
        <span className="shrink-0 whitespace-pre">{end}</span>
      </span>
    </>
  );
}

/** The state of a file in words, over a thin line that fills as its parts arrive. */
function Progress({ row: { phase, percent, size }, crowded }: { row: UploadRow; crowded: boolean }) {
  const words = { checking: "Looking at the file", waiting: percent > 0 ? `Waiting, ${percent}% sent` : crowded ? "Waiting until another file is added or removed" : "Waiting", sending: percent > 0 ? `Sending, ${percent}%` : "Sending", sent: "Sent", adding: "Adding…", added: "Added", stopped: "Stopped", refused: "Not added" }[phase];
  return (
    <>
      <p className="mt-0.5 flex flex-wrap gap-x-3 text-(length:--text-small) text-muted">
        <span>{fileSize(size)}</span>
        <span className={cn("tabular-nums", phase === "sent" || phase === "adding" ? "text-success" : "text-foreground")}>{words}</span>
      </p>
      {/* The words above say the same. */}
      <span aria-hidden="true" className={cn("mt-2 block h-1 overflow-hidden rounded-full bg-surface-raised", phase === "sending" && "skeleton")}>
        <span className={cn("block h-full rounded-full transition-[width] duration-(--duration-component)", phase === "sent" || phase === "adding" ? "bg-success" : "bg-gold")} style={{ width: `${percent}%` }} />
      </span>
    </>
  );
}

type ShowsProps = { id: string; film: boolean; value: boolean | null; error?: string; onChange: (visualization: boolean) => void };

/** Whether the file is a design visualization or a real piece. Nothing is chosen at first, because only the person knows. */
function Shows({ id, film, value, error, onChange }: ShowsProps) {
  const kind = film ? "video" : "image";
  const choices = [
    { is: true, name: shows(kind, true), means: "Made on a computer. Visitors see these words with it." },
    { is: false, name: shows(kind, false), means: "The piece exists and looks like this. Visitors are not told it is a design, so it must be true." },
  ];
  return (
    <fieldset aria-describedby={error ? `${id}-shows` : undefined} className="min-w-0">
      <legend className="text-(length:--text-small) font-semibold">What does it show?</legend>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {choices.map((choice) => (
          <Radio
            key={choice.name}
            name={`${id}-shows`}
            checked={value === choice.is}
            onChange={() => onChange(choice.is)}
            required
            aria-invalid={error ? true : undefined}
            className={cn("items-start rounded-(--radius-field) border px-3 py-2.5 transition-colors duration-(--duration-micro) has-checked:border-gold has-checked:bg-surface", error ? "border-error" : "border-line hover:border-line-strong")}
          >
            <span className="block text-(length:--text-studio-body) font-medium">{choice.name}</span>
            <span className="type-caption block">{choice.means}</span>
          </Radio>
        ))}
      </div>
      {error ? (
        <p id={`${id}-shows`} className="mt-2 text-(length:--text-small) text-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/studio/confirm-dialog";
import { rememberDeleted } from "@/components/studio/deleted-note";
import { counted } from "@/components/studio/format";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Button } from "@/components/ui/button";
import type { MediaKind } from "@/features/media/rules";
import type { MediaDetail } from "@/features/media/studio";
import { deleteMediaAction } from "@/features/media/studio-actions";
import { nounOf } from "../words";

type DeleteItemProps = {
  id: string;
  kind: MediaKind;
  /** The item's English description, for the line the library shows afterwards. */
  name: string;
  owner: boolean;
  source: "upload" | "site";
  used: boolean;
  /** What has an earlier published version that shows it. */
  earlierIn: MediaDetail["earlierIn"];
};

/** What an earlier version is a version of, as in "An earlier version of the article "Caring for resin" shows it". */
const nameOf = ({ type, label }: MediaDetail["earlierIn"][number]) =>
  ({ home: "the home page", product: label, post: `the article "${label}"`, page: `the page "${label}"`, creation: `the creation "${label}"`, testimonial: `the testimonial of ${label}` })[type];

/** The last thing on the page: the button that deletes the item, or the one line that says why it cannot be deleted. */
export function DeleteItem({ id, kind, name, owner, source, used, earlierIn }: DeleteItemProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [deleting, startDeleting] = useTransition();
  const noun = nounOf(kind);

  const why =
    source === "site"
      ? "This is one of the website's own files, so it cannot be deleted here."
      : !owner
        ? `Only the owner can delete ${noun}s.`
        : used
          ? `This ${noun} is used, so it cannot be deleted. Take it out of the places above first.`
          : undefined;

  const [first, ...others] = earlierIn;
  const lostWith = first ? ` An earlier version of ${nameOf(first)}${others.length > 0 ? `, and of ${counted(others.length, "other place", "other places")},` : ""} shows it. Should you bring that version back, this ${noun} will be missing from it.` : null;

  const remove = () => {
    if (deleting) return;
    setError("");
    startDeleting(async () => {
      try {
        const result = await deleteMediaAction({ id });
        if (result.ok) return;
        setError(result.error);
        // Someone may have used it, or deleted it, since this page was opened: show how things stand. Not after the login has ended, which would open the login page over what was typed.
        if (!result.loggedOut) router.refresh();
      } catch (thrown) {
        // Once it is deleted the server opens the library.
        if (sentElsewhere(thrown)) rememberDeleted(thrown, "/studio/media", name || `a ${noun} without a description`);
        else setError("It was not deleted. Check your connection and try again.");
      }
    });
  };

  return (
    <div className="border-t border-line pt-5">
      {why ? (
        <p className="text-(length:--text-small) text-muted">{why}</p>
      ) : (
        <ConfirmDialog
          trigger={
            <Button variant="danger" size="sm" className="min-h-11" aria-disabled={deleting || undefined} aria-busy={deleting || undefined}>
              {deleting ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
              Delete this {noun}
            </Button>
          }
          title={`Delete this ${noun}?`}
          confirm={`Delete the ${noun}`}
          cancel="Keep it"
          danger
          blocked={deleting}
          onConfirm={remove}
        >
          It leaves the library and its files are removed. This cannot be undone. Someone who has its address may still see a copy for up to a week.{lostWith}
        </ConfirmDialog>
      )}
      <p role="alert" className="text-(length:--text-small) text-error">
        {error ? <span className="mt-3 block">{error}</span> : null}
      </p>
    </div>
  );
}

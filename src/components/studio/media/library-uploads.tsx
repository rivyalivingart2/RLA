"use client";

import { counted } from "@/components/studio/format";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { whyNotShown, type MediaView } from "@/features/media/list-view";
import { StorageLine, type Storage } from "./storage-line";
import { UploadArea } from "./upload-area";
import { useUploads } from "./use-upload";

type LibraryUploadsProps = {
  /** The person who is logged in. */
  staffId: string;
  /** The part of the library on the screen, to say of an added item why it is not among them. */
  view: MediaView;
  storage: Storage;
  onShowUnused: () => void;
};

/**
 * The place to add files at the top of the library, and the files on their
 * way. It stands apart from the library, so that a letter typed in a
 * description draws the list of these files again and not the whole page.
 *
 * A link asks first and then throws the files away. The Back button cannot
 * ask, so after that they wait here for the person to come back.
 */
export function LibraryUploads({ staffId, view, storage, onShowUnused }: LibraryUploadsProps) {
  const uploads = useUploads({ staffId, keep: true });
  const left = uploads.unfinished;
  const one = left === 1;
  return (
    <>
      <LeaveGuard
        active={left > 0}
        title={`Leave without adding ${counted(left, "file", "files")}?`}
        text={`${one ? "It is" : "They are"} not in the library yet. What was sent of ${one ? "it" : "them"}, and what you wrote, is thrown away.`}
        leaveLabel="Leave"
        onLeave={() => uploads.queue.clear()}
        samePage
      />
      <UploadArea uploads={uploads} storage={storage} withLinks noteOn={(item) => whyNotShown(item, view)}>
        <StorageLine storage={storage} onShowUnused={onShowUnused} />
      </UploadArea>
    </>
  );
}

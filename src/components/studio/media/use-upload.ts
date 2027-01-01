"use client";

import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { MediaItem } from "@/features/media/studio";
import { cancelUploadAction, finishUploadAction, startUploadAction } from "@/features/media/upload-actions";
import { dropUpload, leftBehind, letGo, noteUpload } from "./left-behind";
import { lookAt } from "./look-at-file";
import { isLosable, UploadQueue, type UploadState } from "./upload-queue";

/** A part that takes longer than this is given up and sent again. On a very slow phone one takes about a minute and a half. */
const longestPart = 4 * 60_000;

/** Sends one part. A redirect is not followed: it leads to the login page, which would look like a good answer. */
async function put(uploadId: string, position: number, data: ArrayBuffer, signal: AbortSignal): Promise<Response> {
  const stop = new AbortController();
  const end = () => stop.abort();
  const timer = setTimeout(end, longestPart);
  signal.addEventListener("abort", end);
  if (signal.aborted) end();
  try {
    return await fetch(`/studio/files/upload/${uploadId}/${position}`, { method: "PUT", body: data, headers: { "Content-Type": "application/octet-stream" }, redirect: "manual", cache: "no-store", signal: stop.signal });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", end);
  }
}

async function takeBack(upload: { uploadId: string }): Promise<void> {
  letGo(upload.uploadId);
  const answer = await cancelUploadAction(upload);
  if (answer.ok || answer.gone) dropUpload(upload.uploadId);
}

const makeQueue = (staffId: string, only?: "image") =>
  new UploadQueue(
    {
      start: async (file) => {
        const started = await startUploadAction(file);
        if (started.ok) noteUpload(started.uploadId, staffId);
        return started;
      },
      finish: async (upload) => {
        const result = await finishUploadAction(upload);
        if (result.ok || result.gone) dropUpload(upload.uploadId);
        return result;
      },
      cancel: takeBack,
      put,
      look: lookAt,
      wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
      forget: (preview) => URL.revokeObjectURL(preview),
    },
    only,
  );

/**
 * The queues that outlive their page, one for each person who logged in here:
 * what one person wrote is never shown to another. They end with the tab.
 */
const kept = new Map<string, UploadQueue>();

function keptQueue(staffId: string): UploadQueue {
  // On the server it would be shared by everyone. Nothing is ever put in there.
  if (typeof window === "undefined") return makeQueue(staffId);
  const queue = kept.get(staffId) ?? makeQueue(staffId);
  kept.set(staffId, queue);
  return queue;
}

const nothing: UploadState = { rows: [], news: "" };

export type Uploads = {
  rows: UploadState["rows"];
  /** The last thing that happened, for a screen reader. */
  news: string;
  /** How many files are not in the library and would be lost with the page. One that is being added at this moment is not among them. */
  unfinished: number;
  queue: UploadQueue;
};

type UploadOptions = {
  /** The person who is logged in. */
  staffId: string;
  /** Left out, pictures and videos are taken. */
  only?: "image";
  /** Told of each item the moment it is in the library. */
  onAdded?: (item: MediaItem) => void;
  /**
   * True where files that are not finished wait when the page is left, until
   * the person comes back to it: the Back button cannot ask first, and Next
   * forgets a page after a few others were opened. Only for the one page that
   * shows them. Left out, they go with the page.
   */
  keep?: boolean;
};

/** The files a person is adding to the library on this page. Draw them with `UploadArea`. */
export function useUploads({ staffId, only, onAdded, keep = false }: UploadOptions): Uploads {
  const [queue] = useState(() => (keep ? keptQueue(staffId) : makeQueue(staffId, only)));
  const { rows, news } = useSyncExternalStore(queue.subscribe, queue.get, () => nothing);

  useEffect(() => queue.onAdded(onAdded ?? (() => {})), [queue, onAdded]);

  useLayoutEffect(() => {
    queue.resume();
    return () => {
      queue.pause();
      // What was added is old news by then: on its own page it may be changed or deleted.
      queue.clear(keep ? (row) => row.phase === "added" : undefined);
    };
  }, [queue, keep]);

  // Once: takes back what an earlier visit left unfinished.
  useEffect(() => {
    void (async () => {
      for (const uploadId of await leftBehind(staffId)) await takeBack({ uploadId });
    })().catch(() => undefined);
  }, [staffId]);

  return { rows, news, unfinished: rows.filter(isLosable).length, queue };
}

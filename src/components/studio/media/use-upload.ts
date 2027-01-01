"use client";

import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { MediaItem } from "@/features/media/studio";
import { cancelUploadAction, finishUploadAction, startUploadAction } from "@/features/media/upload-actions";
import { dropUpload, leftBehind, noteUpload } from "./left-behind";
import { lookAt } from "./look-at-file";
import { isOpen, UploadQueue, type UploadState } from "./upload-queue";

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
  const answer = await cancelUploadAction(upload);
  if (answer.ok || answer.gone) dropUpload(upload.uploadId);
}

const makeQueue = (only?: "image") =>
  new UploadQueue(
    {
      start: async (file) => {
        const started = await startUploadAction(file);
        if (started.ok) noteUpload(started.uploadId);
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

const nothing: UploadState = { rows: [], news: "" };

export type Uploads = {
  rows: UploadState["rows"];
  /** The last thing that happened, for a screen reader. */
  news: string;
  /** How many files are not in the library yet and would be lost with the page. */
  unfinished: number;
  queue: UploadQueue;
};

type UploadOptions = {
  /** Left out, pictures and videos are taken. */
  only?: "image";
  /** Told of each item the moment it is in the library. */
  onAdded?: (item: MediaItem) => void;
  /** What becomes of unfinished files when the page is left: Next keeps a page alive for a while, so they can wait for the person to come back. */
  whenLeft?: "wait" | "drop";
};

/** The files a person is adding to the library on this page. Draw them with `UploadArea`. */
export function useUploads({ only, onAdded, whenLeft = "wait" }: UploadOptions = {}): Uploads {
  const [queue] = useState(() => makeQueue(only));
  const { rows, news } = useSyncExternalStore(queue.subscribe, queue.get, () => nothing);

  useEffect(() => queue.onAdded(onAdded ?? (() => {})), [queue, onAdded]);

  useLayoutEffect(() => {
    queue.resume();
    return () => {
      queue.pause();
      if (whenLeft === "drop") queue.clear();
    };
  }, [queue, whenLeft]);

  // Once: takes back what an earlier visit left unfinished.
  useEffect(() => {
    void (async () => {
      for (const uploadId of await leftBehind()) await takeBack({ uploadId });
    })().catch(() => undefined);
  }, []);

  return { rows, news, unfinished: rows.filter(isOpen).length, queue };
}

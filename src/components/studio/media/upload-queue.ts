/*
 * The files on their way into the library: which one is sent when, what
 * happens when a part is lost, and what the person wrote about each. It holds
 * no screen and no browser parts of its own, so it is tested without either.
 * `useUploads` joins it to the page.
 */
import type { MediaItem } from "@/features/media/studio";
import type { FinishUploadResult, StartUploadResult, UploadRefusal } from "@/features/media/upload-actions";
import { kindOfFile as kindOf, uploadLimits, uploadProblems, type FinishUpload, type MediaKind, type StartUpload } from "@/features/media/rules";
import { loginEnded } from "@/lib/auth/constants";
import { beginning, refusalByBytes, refusalByName, refusalBySides, type Seen } from "./look-at-file";

/**
 * Where a file is on its way.
 * - `checking`, `waiting` (for its turn), `sending`, `sent`, `adding`, `added`.
 * - `stopped`: something went wrong that may pass, so it can be tried again.
 * - `refused`: the library will never take it. It can only be removed.
 */
export type UploadPhase = "checking" | "waiting" | "sending" | "sent" | "adding" | "added" | "stopped" | "refused";

/** One chosen file, as the screen shows it. */
export type UploadRow = {
  key: string;
  name: string;
  size: number;
  /** Nothing for a file that is neither a picture nor a video. */
  kind?: MediaKind;
  phase: UploadPhase;
  /** How much of it has arrived. */
  percent: number;
  /** An address in this browser to show it from, once it has been looked at. */
  preview?: string;
  /** True once the browser has looked at it and could not show it. */
  unseen?: boolean;
  /** The description, as typed. */
  alt: string;
  /** True for a design visualization, false for a real photograph or film. Null until the person chooses. */
  visualization: boolean | null;
  /** "Add to the library" was pressed, so what is missing is pointed out. */
  asked: boolean;
  /** It is added as soon as it has been sent. */
  wanted: boolean;
  /** It was to be added by itself, until something about it was changed: now the button has to be pressed again. */
  held?: boolean;
  /** Why it is stopped or refused, in words. */
  error?: string;
  /** Stopped because there is no room left for it. */
  full?: boolean;
  /** The library item it became. */
  item?: MediaItem;
};

/** The screen's view of the queue: a new object after every change. `news` is the last thing that happened, for a screen reader. */
export type UploadState = { rows: readonly UploadRow[]; news: string };

/** What the queue needs from outside. */
export type UploadTools = {
  start: (file: StartUpload) => Promise<StartUploadResult>;
  finish: (upload: FinishUpload) => Promise<FinishUploadResult>;
  cancel: (upload: { uploadId: string }) => Promise<unknown>;
  /** Sends one part to its address. */
  put: (uploadId: string, position: number, data: ArrayBuffer, signal: AbortSignal) => Promise<Response>;
  look: (file: File, kind: MediaKind) => Promise<Seen>;
  /** Waits before a part is tried again. */
  wait: (milliseconds: number) => Promise<void>;
  /** Forgets an address made by `look`. */
  forget: (preview: string) => void;
};

/** What a row does not show: the file and how far it has come. */
type Work = {
  file: File;
  upload?: { id: string; chunks: number; chunkBytes: number };
  /** The server is being asked to take it. */
  starting?: Promise<StartUploadResult>;
  /** The parts that have arrived. */
  sent: Set<number>;
  /** Stops what is on its way just now. */
  stop?: AbortController;
  seen?: Promise<Seen>;
  /** How often the file was sent anew without being asked, so that it cannot go on for ever. */
  repeats: number;
};

/** Files sent at the same moment. */
const atOnce = 3;
/** How long to wait before the second and the third try of a part. */
const pauses = [1_000, 3_000];

/** Why a file stopped. Without `error` it was stopped on purpose, and there is nothing to say. */
type Halt = { error?: string; final?: boolean; lost?: boolean; full?: boolean; anew?: boolean };

const unreadable = "This file can no longer be read on this device. Choose it again.";

/** True while the file is not in the library and could still be. */
export const isOpen = (row: UploadRow) => row.phase !== "added" && row.phase !== "refused";
/** True while the file is lost when its page is thrown away. One that is being added at this moment gets there all the same. */
export const isLosable = (row: UploadRow) => isOpen(row) && row.phase !== "adding";

/** What is still missing before a file can be added, in words for its fields. */
export function missingIn(row: Pick<UploadRow, "alt" | "visualization">): { alt?: string; visualization?: string } {
  return {
    ...(row.alt.trim().length < uploadLimits.altMin ? { alt: "Write a description first." } : {}),
    ...(row.visualization === null ? { visualization: "Choose what it shows." } : {}),
  };
}
/** True when everything about the file has been said. */
export const isReady = (row: UploadRow) => isOpen(row) && Object.keys(missingIn(row)).length === 0;

export class UploadQueue {
  private state: UploadState = { rows: [], news: "" };
  private readonly work = new Map<string, Work>();
  private readonly listeners = new Set<() => void>();
  private whenAdded: (item: MediaItem) => void = () => {};
  /** True while the page is out of sight. Nothing is sent then. */
  private paused = false;
  /** Files are looked at one after another: a phone has little memory for large pictures. */
  private looking: Promise<void> = Promise.resolve();
  private made = 0;

  constructor(
    private readonly tools: UploadTools,
    private readonly only?: "image",
  ) {}

  /* ---- For the screen. ---- */

  readonly get = (): UploadState => this.state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  /** Names who is told of each item that was added. */
  onAdded(tell: (item: MediaItem) => void): void {
    this.whenAdded = tell;
  }

  /** Takes in chosen or dropped files. Those the library can take are sent at once. */
  add(files: readonly File[]): void {
    const rows = files.map((file): UploadRow => {
      const error = refusalByName(file, this.only);
      const key = `file-${(this.made += 1)}`;
      if (!error) this.work.set(key, { file, sent: new Set(), repeats: 0 });
      return { key, name: file.name, size: file.size, kind: kindOf(file), phase: error ? "refused" : "checking", percent: 0, alt: "", visualization: null, asked: false, wanted: false, ...(error ? { error } : {}) };
    });
    if (rows.length === 0) return;
    const taken = rows.filter((row) => row.phase === "checking");
    const refused = rows.filter((row) => row.phase === "refused").map(refusalNews);
    const start = taken.length > 0 ? [`${taken.length === 1 ? "1 file is" : `${taken.length} files are`} being sent.`] : [];
    this.show([...this.state.rows, ...rows], [...start, ...refused].join(" "));
    for (const row of taken) this.looking = this.looking.then(() => this.check(row.key));
  }

  /**
   * Changes what the person says about a file. One that was to be added as
   * soon as it has been sent no longer is: it would go with half a word.
   */
  edit(key: string, change: Partial<Pick<UploadRow, "alt" | "visualization">>): void {
    const row = this.row(key);
    if (!row || !isLosable(row)) return;
    // A file that stopped goes nowhere by itself: "Try again" is pressed once the words are right.
    if (!row.wanted || row.phase === "stopped") return this.change(key, change);
    this.change(key, { ...change, wanted: false, held: true }, `${row.name} ${heldNews}`);
  }

  /** Answers "What does it show?" for every file where it is not answered yet. */
  markRest(visualization: boolean): void {
    this.show(this.state.rows.map((row) => (isLosable(row) && row.visualization === null ? { ...row, visualization } : row)));
  }

  /**
   * Adds these files to the library: at once, or as soon as they have been
   * sent. Where something is missing it is pointed out instead, and the key of
   * the first such file is returned.
   */
  submit(keys: readonly string[]): string | undefined {
    let first: string | undefined;
    for (const key of keys) {
      const row = this.row(key);
      if (!row || !isLosable(row)) continue;
      const ready = isReady(row);
      this.change(key, { asked: true, wanted: ready, held: undefined });
      if (!ready) first ??= key;
      else if (row.phase === "stopped") this.again(key);
      else if (row.phase === "sent") void this.finish(key);
    }
    return first;
  }

  /** Goes on with a file that stopped, from the part where it stopped. */
  again(key: string): void {
    const row = this.row(key);
    const work = this.work.get(key);
    if (!row || !work || row.phase !== "stopped") return;
    work.repeats = 0;
    this.change(key, { phase: "waiting", error: undefined, full: undefined });
    this.next();
  }

  /** Takes a file off the list. What has been sent of it is deleted. */
  remove(key: string): void {
    const row = this.row(key);
    if (!row || row.phase === "adding") return;
    const work = this.work.get(key);
    this.work.delete(key);
    work?.stop?.abort();
    if (row.preview) this.tools.forget(row.preview);
    this.show(this.state.rows.filter((other) => other.key !== key));
    if (work?.upload && row.phase !== "added") this.takeBack(work.upload.id);
    this.next();
  }

  /** Empties the list. A file that is being added at this moment stays until that is done. */
  clear(which: (row: UploadRow) => boolean = () => true): void {
    for (const row of this.state.rows.filter(which)) this.remove(row.key);
  }

  /** Stops sending while the page is out of sight. */
  pause(): void {
    this.paused = true;
    for (const row of this.state.rows) {
      if (row.phase !== "sending") continue;
      this.work.get(row.key)?.stop?.abort();
      this.change(row.key, { phase: "waiting" });
    }
  }
  /** Goes on where it stopped. */
  resume(): void {
    this.paused = false;
    this.next();
  }

  /* ---- Inside. ---- */

  private row(key: string): UploadRow | undefined {
    return this.state.rows.find((row) => row.key === key);
  }
  private show(rows: readonly UploadRow[], news = this.state.news): void {
    this.state = { rows, news };
    for (const listener of this.listeners) listener();
  }
  private change(key: string, change: Partial<UploadRow>, news?: string): void {
    this.show(this.state.rows.map((row) => (row.key === key ? { ...row, ...change } : row)), news);
  }

  /** Looks at a file before it is sent: how it starts, and how large a picture is. */
  private async check(key: string): Promise<void> {
    const work = this.work.get(key);
    const kind = this.row(key)?.kind;
    if (!work || !kind) return;
    let error: string | undefined;
    try {
      error = refusalByBytes(new Uint8Array(await work.file.slice(0, beginning).arrayBuffer()), kind);
    } catch {
      error = unreadable;
    }
    if (!error) {
      const looked = this.tools.look(work.file, kind).catch((): Seen => ({}));
      work.seen = looked;
      const noted = looked.then((seen) => {
        if (!this.row(key)) return seen.preview && this.tools.forget(seen.preview);
        this.change(key, seen.preview ? { preview: seen.preview } : { unseen: true });
      });
      // A video is sent while its still is being taken. A picture's size says whether it is sent at all.
      if (kind === "image") {
        const { width, height } = await looked;
        await noted;
        if (width !== undefined && height !== undefined) error = refusalBySides(width, height);
      }
    }
    if (!this.row(key)) return;
    if (error) return this.refuse(key, error);
    this.change(key, { phase: "waiting" });
    this.next();
  }

  private refuse(key: string, error: string): void {
    const upload = this.work.get(key)?.upload;
    this.work.delete(key);
    if (upload) this.takeBack(upload.id);
    const row = this.row(key);
    if (row) this.change(key, { phase: "refused", error, wanted: false }, refusalNews({ ...row, error }));
  }

  /** Starts the files whose turn it is: three at a time, and never more on the server than it lets one person have waiting. */
  private next(): void {
    if (this.paused) return;
    for (const row of this.state.rows) {
      if (row.phase !== "waiting") continue;
      const sending = this.state.rows.filter((other) => other.phase === "sending").length;
      if (sending >= atOnce) return;
      const started = this.work.get(row.key)?.upload !== undefined;
      const there = [...this.work.values()].filter((work) => work.upload).length;
      const starting = this.state.rows.filter((other) => other.phase === "sending" && !this.work.get(other.key)?.upload).length;
      if (!started && there + starting >= uploadLimits.waiting) continue;
      void this.send(row.key);
    }
  }

  private async send(key: string): Promise<void> {
    const work = this.work.get(key);
    const row = this.row(key);
    if (!work || !row?.kind) return;
    const stop = new AbortController();
    work.stop = stop;
    this.change(key, { phase: "sending" });
    const halt = await this.sendAll(key, work, row.kind, stop.signal);
    // Removed or paused meanwhile: whoever did that has said where the file stands now.
    if (stop.signal.aborted) return;
    if (halt) this.halted(key, work, halt);
    else {
      const wanted = this.row(key)?.wanted;
      const over = this.state.rows.every((other) => other.key === key || !isOpen(other) || other.phase === "sent" || other.phase === "adding");
      this.change(key, { phase: "sent", percent: 100 }, over && !wanted ? "Everything has been sent." : undefined);
      if (wanted) void this.finish(key);
    }
    this.next();
  }

  /** Sends every part that has not arrived yet, one after another. Nothing is returned when all of them are there. */
  private async sendAll(key: string, work: Work, kind: MediaKind, signal: AbortSignal): Promise<Halt | undefined> {
    const { file } = work;
    if (!work.upload) {
      let started: StartUploadResult;
      try {
        // Asked once, also when the page went out of sight and came back before the answer did.
        work.starting ??= this.tools.start({ kind, name: file.name.slice(0, 500), type: file.type.slice(0, 200), size: file.size });
        started = await work.starting;
      } catch {
        return { lost: true };
      } finally {
        work.starting = undefined;
      }
      if (!started.ok) return haltFor(started);
      const { uploadId: id, chunks, chunkBytes } = started;
      // Removed while it was being started: there is nobody left to send it.
      if (!this.work.has(key)) this.takeBack(id);
      else work.upload = { id, chunks, chunkBytes };
    }
    const { upload } = work;
    for (let position = 0; upload && position < upload.chunks; position += 1) {
      if (signal.aborted) return {};
      if (work.sent.has(position)) continue;
      let data: ArrayBuffer;
      try {
        data = await file.slice(position * upload.chunkBytes, (position + 1) * upload.chunkBytes).arrayBuffer();
      } catch {
        return { error: unreadable, final: true };
      }
      const halt = await this.sendPart(upload.id, position, data, signal);
      if (halt) return halt;
      work.sent.add(position);
      this.change(key, { percent: Math.min(99, Math.round((work.sent.size / upload.chunks) * 100)) });
    }
    return undefined;
  }

  /** Sends one part. A part that gets lost is tried twice more before it is called lost. */
  private async sendPart(uploadId: string, position: number, data: ArrayBuffer, signal: AbortSignal): Promise<Halt | undefined> {
    for (let attempt = 0; ; attempt += 1) {
      let response: Response | undefined;
      try {
        response = await this.tools.put(uploadId, position, data, signal);
      } catch {
        // No answer at all.
      }
      if (signal.aborted) return {};
      if (response) {
        // With `redirect: "manual"` a redirect to the login page has this type and no status.
        if (response.type === "opaqueredirect" || response.status === 401 || (response.status >= 300 && response.status < 400)) return { error: loginEnded };
        const answer: unknown = await response.json().catch(() => undefined);
        if (signal.aborted) return {};
        const { ok, error } = (typeof answer === "object" && answer ? answer : {}) as { ok?: unknown; error?: unknown };
        if (response.ok && ok === true) return undefined;
        if (response.status === 404) return { anew: true };
        if (response.status === 403 || response.status === 413) return { error: typeof error === "string" ? error : "The server did not take this file." };
      }
      if (attempt >= pauses.length) return { lost: true };
      await this.tools.wait(pauses[attempt]);
      if (signal.aborted) return {};
    }
  }

  /** Adds a file that has been sent to the library, with what the person wrote about it. */
  private async finish(key: string): Promise<void> {
    const work = this.work.get(key);
    const row = this.row(key);
    if (!work?.upload || !row || row.phase === "adding") return;
    // The fields can be changed until this moment.
    if (!isReady(row) || row.visualization === null) return this.change(key, { wanted: false });
    this.change(key, { phase: "adding" });
    let result: FinishUploadResult | undefined;
    try {
      const seen = row.kind === "video" ? await work.seen : undefined;
      result = await this.tools.finish({ uploadId: work.upload.id, alt: { en: row.alt.trim() }, visualization: row.visualization, ...(seen ? { width: seen.width, height: seen.height, poster: seen.still } : {}) });
    } catch {
      // No answer. Trying again is safe: a file is never added twice.
    }
    if (result?.ok) {
      this.work.delete(key);
      if (row.preview) this.tools.forget(row.preview);
      const open = this.state.rows.filter((other) => other.key !== key && isOpen(other));
      // The end of the work, or of this part of it, is told with the last one.
      const rest = open.some((other) => other.wanted) ? "" : open.length > 0 ? ` ${open.length === 1 ? "1 file is" : `${open.length} files are`} not added yet.` : " Nothing is left to add.";
      this.change(key, { phase: "added", item: result.item, preview: undefined }, `Added: ${result.item.alt.en}.${rest}`);
      this.whenAdded(result.item);
    } else if (result?.missing && work.repeats < 2) {
      // Some parts are not there after all. Only those are sent again, and then it is added.
      for (const position of result.missing) work.sent.delete(position);
      work.repeats += 1;
      this.change(key, { phase: "waiting" });
    } else {
      this.halted(key, work, result ? haltFor(result) : { lost: true });
    }
    this.next();
  }

  /** Says why a file stopped, and whether it can go on. */
  private halted(key: string, work: Work, halt: Halt): void {
    const row = this.row(key);
    if (!row) return;
    // The server no longer has what was sent, but the file is still here: it starts again from the beginning, once.
    if (halt.anew && work.repeats < 1) {
      work.repeats += 1;
      work.upload = undefined;
      work.sent.clear();
      return this.change(key, { phase: "waiting", percent: 0 });
    }
    if (halt.final || halt.anew) return this.refuse(key, halt.error ?? uploadProblems.unknown);
    const error = halt.lost ? (row.phase === "sending" && row.percent > 0 ? `The connection was lost at ${row.percent}%. What you wrote is kept.` : "The connection was lost. What you wrote is kept.") : (halt.error ?? uploadProblems.missing);
    this.change(key, { phase: "stopped", error, ...(halt.full ? { full: true } : {}) }, `${row.name}: ${error}`);
  }

  /** Deletes what was sent of a file nobody wants any more. If that fails, the server tidies it up the next day. */
  private takeBack(uploadId: string): void {
    void this.tools.cancel({ uploadId }).catch(() => undefined);
  }
}

/** Follows a file's name for a screen reader, and "It" on the screen. */
export const heldNews = "is not added by itself any more, because you changed something. Press Add to the library when it is right.";
const refusalNews = (row: Pick<UploadRow, "name" | "error">) => `${row.name}: ${row.error}`;

/** What the server's refusal means for the file. */
function haltFor({ error, gone, loggedOut }: UploadRefusal): Halt {
  if (loggedOut) return { error };
  if (error === uploadProblems.unknown) return { anew: true };
  // `gone` comes with a file that can never be added. A start is refused for good when the file itself is the reason.
  const forGood = [uploadProblems.type, uploadProblems.notPicture, uploadProblems.notVideo, uploadProblems.empty, uploadProblems.pictureTooBig, uploadProblems.videoTooBig] as string[];
  if (gone || forGood.includes(error)) return { error, final: true };
  return { error, full: error === uploadProblems.full };
}

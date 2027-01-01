import assert from "node:assert/strict";
import { test } from "node:test";
import { fileSize } from "@/components/studio/format";
import { refusalByBytes, refusalByName, refusalBySides, type Seen } from "@/components/studio/media/look-at-file";
import { noRoomFor } from "@/components/studio/media/storage-line";
import { missingIn, UploadQueue, type UploadTools } from "@/components/studio/media/upload-queue";
import { uploadLimits, uploadProblems, type FinishUpload } from "@/features/media/rules";
import type { MediaItem } from "@/features/media/studio";
import type { FinishUploadResult, StartUploadResult } from "@/features/media/upload-actions";
import { loginEnded } from "@/lib/auth/constants";

const MB = 1024 * 1024;
const jpg = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1];
const mp4 = [0, 0, 0, 24, ...Buffer.from("ftypisom")];

const file = (name: string, size = 100, first: number[] = jpg, type = "image/jpeg") => {
  const bytes = new Uint8Array(size);
  bytes.set(first.slice(0, size));
  return new File([bytes], name, { type });
};
const film = (name: string, size = 100) => file(name, size, mp4, "video/mp4");
const answer = (status = 200, body: unknown = status === 200 ? { ok: true } : { ok: false, error: "no" }) => Response.json(body, { status });
/** What a browser gives for a redirect it was told not to follow. */
const redirected = () => ({ type: "opaqueredirect", status: 0, ok: false }) as Response;

const itemOf = ({ uploadId, alt, visualization }: FinishUpload) => ({ id: uploadId, kind: "image", alt, visualization, useCount: 0 }) as unknown as MediaItem;

/**
 * A queue with a stand-in for the server. `put` may be given to lose parts;
 * parts that wait at a `gate` arrive only when it is opened.
 */
function makeQueue(change: Partial<UploadTools> = {}, only?: "image") {
  const log = { started: [] as string[], parts: [] as string[], finished: [] as FinishUpload[], cancelled: [] as string[], waits: [] as number[], forgotten: [] as string[], added: [] as string[], most: 0 };
  let going = 0;
  const tools: UploadTools = {
    start: async ({ name, size }) => {
      log.started.push(name);
      return { ok: true, uploadId: `id-${log.started.length}`, chunkBytes: uploadLimits.chunkBytes, chunks: Math.ceil(size / uploadLimits.chunkBytes) };
    },
    put: async (uploadId, position) => {
      log.parts.push(`${uploadId}/${position}`);
      return answer();
    },
    finish: async (upload) => {
      log.finished.push(upload);
      return { ok: true, item: itemOf(upload) };
    },
    cancel: async ({ uploadId }) => void log.cancelled.push(uploadId),
    look: async (): Promise<Seen> => ({ width: 800, height: 600, preview: "blob:seen" }),
    wait: async (milliseconds) => void log.waits.push(milliseconds),
    forget: (preview) => void log.forgotten.push(preview),
    ...change,
  };
  const put = tools.put;
  tools.put = async (...part) => {
    going += 1;
    log.most = Math.max(log.most, going);
    try {
      return await put(...part);
    } finally {
      going -= 1;
    }
  };
  const queue = new UploadQueue(tools, only);
  queue.onAdded((item) => log.added.push(item.id));
  const rows = () => queue.get().rows;
  return { queue, log, rows, phases: () => rows().map((row) => row.phase) };
}

/** Lets everything that waits for nothing but the next moment happen. */
const settled = async () => {
  for (let turn = 0; turn < 60; turn += 1) await new Promise((resolve) => setImmediate(resolve));
};
function gate() {
  const waiting: (() => void)[] = [];
  return { pass: () => new Promise<void>((resolve) => waiting.push(resolve)), open: () => waiting.splice(0).forEach((resolve) => resolve()), count: () => waiting.length };
}

/* -------------------------------------------------------------------------- */
/* What is said of a file before it is sent.                                   */
/* -------------------------------------------------------------------------- */

test("a file the library cannot take is refused in its own words before it is sent", () => {
  const ask = (name: string, type: string, size = 10, only?: "image") => refusalByName({ name, type, size }, only) ?? "";
  assert.equal(ask("a.jpg", "image/jpeg", 20 * MB), "");
  assert.equal(ask("a.jpg", "image/jpeg", 24 * MB), "This picture is 24 MB. The most is 20 MB.");
  assert.equal(ask("a.jpg", "image/jpeg", 20 * MB + 1), "This picture is 20.1 MB. The most is 20 MB.", "never the limit itself");
  assert.equal(ask("a.mp4", "video/mp4", 52 * MB), "This video is 52 MB. The most is 40 MB.");
  assert.match(ask("IMG_1.HEIC", ""), /iPhone HEIC/);
  assert.match(ask("a", "image/heif"), /iPhone HEIC/);
  assert.match(ask("a.pdf", "application/pdf"), /cannot be added\. Use a JPG, PNG or WebP picture, or an MP4/);
  assert.match(ask("clip.mov", "video/quicktime"), /MOV/);
  assert.equal(ask("a.png", "image/png", 0), uploadProblems.empty);

  // The product editor takes pictures only.
  assert.match(ask("a.mp4", "video/mp4", 10, "image"), /Only pictures/);
  assert.match(ask("clip.mov", "video/quicktime", 10, "image"), /Only pictures/);
  assert.equal(ask("a.pdf", "application/pdf", 10, "image"), "This file cannot be added. Use a JPG, PNG or WebP picture.");
  assert.equal(ask("a.webp", "image/webp", 10, "image"), "");
});

test("the first bytes tell what a file really is", () => {
  const box = (brand: string) => Uint8Array.from([0, 0, 0, 24, ...Buffer.from(`ftyp${brand}`)]);
  assert.equal(refusalByBytes(Uint8Array.from(jpg), "image"), undefined);
  assert.equal(refusalByBytes(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), "image"), undefined);
  assert.equal(refusalByBytes(Uint8Array.from(Buffer.from("RIFF1234WEBP")), "image"), undefined);
  assert.match(refusalByBytes(box("heic"), "image") ?? "", /iPhone HEIC/, "named JPG on the way, HEIC inside");
  assert.equal(refusalByBytes(box("avif"), "image"), uploadProblems.notPicture);
  assert.equal(refusalByBytes(box("isom"), "image"), uploadProblems.notPicture);
  assert.equal(refusalByBytes(Uint8Array.from(Buffer.from("<svg></svg>")), "image"), uploadProblems.notPicture);
  for (const brand of ["isom", "mp42", "M4V "]) assert.equal(refusalByBytes(box(brand), "video"), undefined, brand);
  assert.equal(refusalByBytes(Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]), "video"), undefined);
  assert.equal(refusalByBytes(box("qt  "), "video"), uploadProblems.notVideo);
  assert.equal(refusalByBytes(Uint8Array.from(jpg), "video"), uploadProblems.notVideo);
  assert.equal(refusalByBytes(new Uint8Array(0), "image"), uploadProblems.notPicture);

  assert.equal(refusalBySides(320, 320), undefined);
  assert.equal(refusalBySides(300, 200), "This picture is 300 × 200 pixels. Each side must be at least 320.");
  assert.equal(refusalBySides(10_000, 7_000), uploadProblems.tooManyPixels);
});

test("sizes and the room for files are said in plain numbers", () => {
  assert.deepEqual([10, 300 * 1024, 2.44 * MB, 3 * MB, 24.4 * MB].map(fileSize), ["1 KB", "300 KB", "2.4 MB", "3 MB", "24 MB"]);
  assert.equal(noRoomFor({ usedBytes: 296 * MB, capBytes: 300 * MB, owner: true }), "There is no room for this file: 296 of 300 MB is used. Delete uploads that are not used, then try again.");
  assert.equal(noRoomFor({ usedBytes: 299.9 * MB, capBytes: 300 * MB, owner: false }), "There is no room for this file: 299 of 300 MB is used. Ask the owner to delete uploads that are not used.");
});

/* -------------------------------------------------------------------------- */
/* Sending.                                                                    */
/* -------------------------------------------------------------------------- */

test("a file is sent in parts, one after another, and added with what was written", async () => {
  const { queue, log, rows, phases } = makeQueue();
  queue.add([file("tray.jpg", 5 * MB)]);
  assert.deepEqual(phases(), ["checking"], "the row is there at once");
  assert.equal(queue.get().news, "1 file is being sent.");
  const [{ key }] = rows();
  queue.edit(key, { alt: "  A green tray " });
  await settled();
  assert.deepEqual(log.parts, ["id-1/0", "id-1/1", "id-1/2"]);
  assert.equal(log.most, 1);
  assert.deepEqual([rows()[0].phase, rows()[0].percent, rows()[0].preview], ["sent", 100, "blob:seen"]);
  assert.equal(queue.get().news, "Everything has been sent.");

  assert.equal(queue.submit([key]), key, "nobody said what it shows yet");
  assert.deepEqual(missingIn(rows()[0]), { visualization: "Choose what it shows." });
  assert.ok(rows()[0].asked && log.finished.length === 0);

  queue.edit(key, { visualization: false });
  assert.equal(log.finished.length, 0, "answering does not add it: the button does");
  assert.equal(queue.submit([key]), undefined);
  await settled();
  assert.deepEqual(log.finished, [{ uploadId: "id-1", alt: { en: "A green tray" }, visualization: false }]);
  assert.deepEqual([phases(), log.added, log.forgotten], [["added"], ["id-1"], ["blob:seen"]]);
  assert.equal(queue.get().news, "Added: A green tray. Nothing is left to add.");
  queue.submit([key]);
  queue.remove(key);
  await settled();
  assert.deepEqual([log.finished.length, log.cancelled.length, rows().length], [1, 0, 0], "a finished item is not added again, nor taken back");
});

test("three files at most are sent at the same moment, and no more wait on the server than one person may have", async () => {
  const door = gate();
  const { queue, log, rows, phases } = makeQueue({ put: async () => (await door.pass(), answer()) });
  queue.add(Array.from({ length: 12 }, (_, index) => file(`${index}.jpg`)));
  await settled();
  assert.equal(phases().filter((phase) => phase === "sending").length, 3);
  assert.equal(door.count(), 3);
  for (let turn = 0; turn < 6; turn += 1) {
    door.open();
    await settled();
  }
  assert.equal(log.most, 3);
  assert.equal(log.started.length, uploadLimits.waiting);
  assert.deepEqual(phases().slice(-2), ["waiting", "waiting"], "they wait until one of the others is added or removed");
  queue.remove(rows()[0].key);
  queue.edit(rows()[0].key, { alt: "A tray", visualization: true });
  queue.submit([rows()[0].key]);
  await settled();
  door.open();
  await settled();
  assert.equal(log.started.length, 12);
  assert.deepEqual(log.cancelled, ["id-1"]);
});

test("pressed while it is still being sent, a file is added as soon as it has arrived", async () => {
  const door = gate();
  const { queue, log, rows } = makeQueue({ put: async () => (await door.pass(), answer()) });
  queue.add([file("a.jpg"), file("b.jpg")]);
  await settled();
  const [a, b] = rows().map((row) => row.key);
  queue.markRest(true);
  for (const key of [a, b]) queue.edit(key, { alt: "A tray" });
  queue.submit([a, b]);
  assert.ok(rows().every((row) => row.wanted));
  queue.edit(b, { alt: "A gre" });
  assert.match(queue.get().news, /^b\.jpg is not added by itself any more/);
  door.open();
  await settled();
  assert.deepEqual(log.finished.map((upload) => upload.alt.en), ["A tray"], "nothing is added while its words are being changed");
  assert.deepEqual([rows()[1].phase, rows()[1].wanted, rows()[1].held], ["sent", false, true]);
  queue.edit(b, { alt: "A green tray" });
  queue.submit([b]);
  await settled();
  assert.deepEqual(log.finished.map((upload) => upload.alt.en), ["A tray", "A green tray"]);
  assert.equal(rows()[1].phase, "added");
});

test("correcting the words of a file that stopped takes nothing back: it goes on when asked to", async () => {
  let lost = true;
  const { queue, log, rows } = makeQueue({ put: async () => (lost ? Promise.reject(new Error("offline")) : answer()) });
  queue.add([file("a.jpg")]);
  const [{ key }] = rows();
  queue.edit(key, { alt: "A tabel", visualization: true });
  queue.submit([key]);
  await settled();
  assert.equal(rows()[0].phase, "stopped");
  queue.edit(key, { alt: "A table" });
  assert.deepEqual([rows()[0].wanted, rows()[0].held], [true, undefined]);
  lost = false;
  queue.again(key);
  await settled();
  assert.deepEqual(log.finished.map((upload) => upload.alt.en), ["A table"]);
});

test("marking the rest leaves the answered ones alone", async () => {
  const { queue, rows } = makeQueue();
  queue.add([file("a.jpg"), file("b.jpg"), file("c.pdf", 10, [], "application/pdf"), file("d.jpg")]);
  queue.edit(rows()[0].key, { visualization: false });
  queue.markRest(true);
  await settled();
  assert.deepEqual(rows().map((row) => row.visualization), [false, true, null, true]);
});

/* -------------------------------------------------------------------------- */
/* When something goes wrong.                                                  */
/* -------------------------------------------------------------------------- */

test("a lost part is tried twice more, then the person is asked, and only what is missing is sent", async () => {
  let lost = true;
  const { queue, log, rows } = makeQueue({
    put: async (uploadId, position) => {
      log.parts.push(`${uploadId}/${position}`);
      if (position === 1 && lost) throw new TypeError("Failed to fetch");
      return answer();
    },
  });
  queue.add([file("a.jpg", 5 * MB)]);
  await settled();
  assert.deepEqual(log.parts, ["id-1/0", "id-1/1", "id-1/1", "id-1/1"]);
  assert.deepEqual(log.waits, [1_000, 3_000]);
  assert.deepEqual([rows()[0].phase, rows()[0].error], ["stopped", "The connection was lost at 33%. What you wrote is kept."]);

  lost = false;
  queue.edit(rows()[0].key, { alt: "A tray", visualization: true });
  queue.again(rows()[0].key);
  await settled();
  assert.deepEqual(log.parts.slice(4), ["id-1/1", "id-1/2"]);
  assert.deepEqual([log.started.length, rows()[0].phase, rows()[0].alt], [1, "sent", "A tray"]);
});

test("a server error and an answer that is not the site's own are tried again; a refusal is not", async () => {
  const answers = [answer(500), new Response("<html>", { status: 200 }), answer()];
  const first = makeQueue({ put: async () => answers.shift() ?? answer() });
  first.queue.add([file("a.jpg")]);
  await settled();
  assert.equal(first.rows()[0].phase, "sent");

  let asked = 0;
  const second = makeQueue({ put: async () => ((asked += 1), answer(403, { ok: false, error: "This did not come from Studio." })) });
  second.queue.add([file("a.jpg")]);
  await settled();
  assert.deepEqual([asked, second.rows()[0].phase, second.rows()[0].error], [1, "stopped", "This did not come from Studio."]);
});

test("an ended login stops a file and loses nothing, whether it shows as a 401, a redirect or an action's answer", async () => {
  for (const ended of [() => answer(401), redirected]) {
    let over = true;
    const { queue, log, rows } = makeQueue({ put: async () => (over ? ended() : answer()) });
    queue.add([file("a.jpg")]);
    await settled();
    assert.deepEqual([rows()[0].phase, rows()[0].error, log.waits.length], ["stopped", loginEnded, 0]);
    over = false;
    queue.again(rows()[0].key);
    await settled();
    assert.equal(rows()[0].phase, "sent");
  }

  const refusal = { ok: false as const, error: loginEnded, loggedOut: true as const };
  const results: FinishUploadResult[] = [refusal];
  const { queue, log, rows } = makeQueue({ finish: async (upload) => results.shift() ?? { ok: true, item: itemOf(upload) } });
  queue.add([file("a.jpg")]);
  queue.edit(rows()[0].key, { alt: "A tray", visualization: true });
  queue.submit([rows()[0].key]);
  await settled();
  assert.deepEqual([rows()[0].phase, rows()[0].error, rows()[0].alt], ["stopped", loginEnded, "A tray"]);
  queue.again(rows()[0].key);
  await settled();
  assert.deepEqual([rows()[0].phase, log.added.length], ["added", 1], "after logging in again one press is enough");

  const start = makeQueue({ start: async () => refusal });
  start.queue.add([file("a.jpg")]);
  await settled();
  assert.deepEqual([start.rows()[0].phase, start.rows()[0].error], ["stopped", loginEnded]);
});

test("what the server finds missing when adding is sent again by itself, but not for ever", async () => {
  let gaps = 1;
  const { queue, log, rows } = makeQueue({ finish: async (upload) => ((gaps -= 1) >= 0 ? { ok: false, error: uploadProblems.missing, missing: [1] } : { ok: true, item: itemOf(upload) }) });
  const add = async () => {
    queue.add([file("a.jpg", 5 * MB)]);
    const { key } = rows()[rows().length - 1];
    queue.edit(key, { alt: "A tray", visualization: true });
    queue.submit([key]);
    await settled();
    return rows().find((row) => row.key === key);
  };
  assert.equal((await add())?.phase, "added");
  assert.deepEqual(log.parts, ["id-1/0", "id-1/1", "id-1/2", "id-1/1"]);
  gaps = 1_000;
  const row = await add();
  assert.deepEqual([row?.phase, row?.error], ["stopped", uploadProblems.missing]);
});

test("an upload the server no longer has starts again from the beginning, once", async () => {
  const gone = new Set(["id-1"]);
  const one = makeQueue({ put: async (uploadId) => (gone.has(uploadId) ? answer(404, { ok: false, error: uploadProblems.unknown }) : answer()) });
  one.queue.add([file("a.jpg")]);
  await settled();
  assert.deepEqual([one.log.started.length, one.rows()[0].phase], [2, "sent"]);

  const two = makeQueue({ put: async () => answer(404) });
  two.queue.add([file("a.jpg")]);
  await settled();
  assert.deepEqual([two.log.started.length, two.rows()[0].phase, two.rows()[0].error], [2, "refused", uploadProblems.unknown]);
});

test("a full store and too many waiting files can be tried again; a file that can never be added cannot", async () => {
  const starts: StartUploadResult[] = [{ ok: false, error: uploadProblems.full }, { ok: false, error: uploadProblems.many }];
  const { queue, rows, phases } = makeQueue({ start: async () => starts.shift() ?? { ok: true, uploadId: "id", chunkBytes: uploadLimits.chunkBytes, chunks: 1 } });
  queue.add([file("a.jpg"), file("b.jpg")]);
  await settled();
  assert.deepEqual(phases(), ["stopped", "stopped"]);
  assert.deepEqual(rows().map((row) => Boolean(row.full)), [true, false]);
  queue.again(rows()[0].key);
  await settled();
  assert.deepEqual([rows()[0].phase, rows()[0].full], ["sent", undefined]);

  const damaged = makeQueue({ finish: async () => ({ ok: false, error: uploadProblems.damaged, gone: true }) });
  damaged.queue.add([file("a.jpg")]);
  const { key } = damaged.rows()[0];
  damaged.queue.edit(key, { alt: "A tray", visualization: true });
  damaged.queue.submit([key]);
  await settled();
  assert.deepEqual([damaged.rows()[0].phase, damaged.rows()[0].error], ["refused", uploadProblems.damaged]);
  damaged.queue.again(key);
  assert.equal(damaged.phases()[0], "refused");
});

test("a file that disappears from the device half-way is refused, and what was sent of it is taken back", async () => {
  const moved = file("a.jpg", 5 * MB);
  const slice = moved.slice.bind(moved);
  moved.slice = (start = 0, end) => {
    const part = slice(start, end);
    if (start > 0) part.arrayBuffer = () => Promise.reject(new DOMException("gone", "NotReadableError"));
    return part;
  };
  const { queue, log, rows } = makeQueue();
  queue.add([moved]);
  await settled();
  assert.equal(rows()[0].phase, "refused");
  assert.match(rows()[0].error ?? "", /no longer be read on this device/);
  assert.deepEqual([log.parts, log.cancelled], [["id-1/0"], ["id-1"]]);
});

test("files that are refused on sight are never sent", async () => {
  const { queue, log, rows, phases } = makeQueue({ look: async () => ({ width: 300, height: 200 }) });
  queue.add([file("big.jpg", 20 * MB + 1), file("fake.jpg", 50, [1, 2, 3]), file("small.jpg")]);
  assert.equal(phases()[0], "refused");
  await settled();
  assert.deepEqual(phases(), ["refused", "refused", "refused"]);
  assert.match(rows()[2].error ?? "", /300 × 200/);
  assert.deepEqual([log.started.length, log.parts.length], [0, 0]);
  assert.match(queue.get().news, /^small\.jpg: /, "a screen reader hears each refusal with its file");

  // A browser that cannot open the picture leaves the judgement to the server.
  const unsure = makeQueue({ look: async () => ({}) });
  unsure.queue.add([file("odd.jpg")]);
  await settled();
  assert.deepEqual([unsure.rows()[0].phase, unsure.rows()[0].unseen], ["sent", true]);
});

/* -------------------------------------------------------------------------- */
/* Videos, leaving and removing.                                               */
/* -------------------------------------------------------------------------- */

test("a video is sent while its still is taken, and added with the still and its size", async () => {
  const still = new Blob(["still"]);
  const eyes = gate();
  const { queue, log, rows } = makeQueue({ look: async () => (await eyes.pass(), { width: 1920, height: 1080, still, preview: "blob:still" }) });
  queue.add([film("pour.mp4")]);
  await settled();
  assert.equal(rows()[0].phase, "sent");
  queue.edit(rows()[0].key, { alt: "Resin is poured", visualization: false });
  queue.submit([rows()[0].key]);
  await settled();
  assert.deepEqual([rows()[0].phase, log.finished.length], ["adding", 0], "it waits for the still");
  eyes.open();
  await settled();
  assert.deepEqual(log.finished, [{ uploadId: "id-1", alt: { en: "Resin is poured" }, visualization: false, width: 1920, height: 1080, poster: still }]);

  const blind = makeQueue({ look: async () => Promise.reject(new Error("no")) });
  blind.queue.add([film("odd.mp4")]);
  await settled();
  assert.deepEqual([blind.rows()[0].phase, blind.rows()[0].unseen], ["sent", true]);
  blind.queue.edit(blind.rows()[0].key, { alt: "A film", visualization: false });
  blind.queue.submit([blind.rows()[0].key]);
  await settled();
  assert.equal(blind.rows()[0].phase, "added", "a video without a still is allowed");
});

test("nothing is sent while the page is out of sight, and it goes on from the same part", async () => {
  const door = gate();
  const starts = gate();
  const { queue, log, rows } = makeQueue({
    start: async ({ name }) => {
      log.started.push(name);
      await starts.pass();
      return { ok: true, uploadId: "id-1", chunkBytes: uploadLimits.chunkBytes, chunks: 3 };
    },
    put: async (uploadId, position, _data, signal) => {
      await door.pass();
      if (signal.aborted) throw new DOMException("stopped", "AbortError");
      log.parts.push(`${uploadId}/${position}`);
      return answer();
    },
  });
  queue.add([file("a.jpg", 5 * MB)]);
  await settled();
  // Away and back before the server has even answered: it is asked only once.
  queue.pause();
  queue.resume();
  starts.open();
  await settled();
  assert.deepEqual([log.started.length, door.count()], [1, 1]);
  door.open();
  await settled();
  queue.pause();
  assert.equal(rows()[0].phase, "waiting");
  door.open();
  await settled();
  assert.deepEqual(log.parts, ["id-1/0"]);
  queue.resume();
  for (let turn = 0; turn < 3; turn += 1) {
    await settled();
    door.open();
  }
  await settled();
  assert.deepEqual([log.parts, rows()[0].phase], [["id-1/0", "id-1/1", "id-1/2"], "sent"]);
});

test("removing a file stops it, and what was sent is taken back, whenever that is", async () => {
  const starts = gate();
  const early = makeQueue({ start: async () => (await starts.pass(), { ok: true, uploadId: "late", chunkBytes: uploadLimits.chunkBytes, chunks: 1 }) });
  early.queue.add([file("a.jpg")]);
  await settled();
  early.queue.remove(early.rows()[0].key);
  assert.deepEqual([early.rows().length, early.log.forgotten], [0, ["blob:seen"]]);
  starts.open();
  await settled();
  assert.deepEqual([early.log.cancelled, early.log.parts], [["late"], []], "the answer came after it was removed");

  const door = gate();
  const busy = makeQueue({ finish: async (upload) => (await door.pass(), { ok: true, item: itemOf(upload) }) });
  busy.queue.add([file("a.jpg"), file("b.jpg"), file("c.pdf", 10, [], "application/pdf")]);
  await settled();
  busy.queue.edit(busy.rows()[0].key, { alt: "A tray", visualization: true });
  busy.queue.submit([busy.rows()[0].key]);
  busy.queue.clear();
  assert.deepEqual(busy.phases(), ["adding"], "what is being added at this moment cannot be stopped any more");
  door.open();
  await settled();
  assert.deepEqual([busy.phases(), busy.log.cancelled], [["added"], ["id-2"]]);
});

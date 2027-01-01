import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { eq, like, sql } from "drizzle-orm";
import sharp from "sharp";
import { neonExecutor } from "../../src/db/neon-executor";
import { blogPosts, collections, creationImages, creations, media, orderPhotos, pages, productImages, products, staff as staffTable, storedFileChunks, storedFiles, testimonials } from "../../src/db/schema";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { mediaSrc, mediaSrcSet } from "../../src/features/media/address";
import { copyWidths, prepareCopies, preparePhoto } from "../../src/features/media/images";
import { receivePart } from "../../src/features/media/receive";
import { chunkLength, chunksOf, fileProblem, finishSchema, kindOfFile, mediaDetailsSchema, saveMediaSchema, uploadLimits, uploadProblems, type MediaSeen } from "../../src/features/media/rules";
import { serveUpload } from "../../src/features/media/serve";
import { deleteMedia, getMedia, listMedia, logMediaEdit, searchMedia, storageUse, updateMedia } from "../../src/features/media/studio";
import { addPart, cancelUpload, finishUpload, startUpload, type UploadDetails } from "../../src/features/media/upload";
import { videoType, withoutNotes } from "../../src/features/media/video";
import { saveOrder } from "../../src/features/orders/save";
import { loadCatalogue } from "../../src/features/products/catalogue";
import type { ProductDoc } from "../../src/features/products/doc";
import { getStudioProduct, publishProduct, saveProductDraft } from "../../src/features/products/studio";
import type { Staff } from "../../src/features/staff/store";
import { customerPhotosFit, fileInfo, libraryStorageCapBytes, privateStorageCapBytes, readFile, readFileRange, storedBytes, storeFile } from "../../src/lib/storage";
import { config } from "../../src/proxy";
import { createNeonTestDatabase, url } from "../helpers/neon-database";

type Database = Awaited<ReturnType<typeof createNeonTestDatabase>>["db"];
const MB = 1024 * 1024;

/** A fresh database with an owner and a helper, and with the starting products when a test needs them. */
async function studio({ withProducts = false } = {}) {
  const { db } = await createNeonTestDatabase();
  if (withProducts) await seedProductsIfEmpty(neonExecutor(url), JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  const person = { id: staffTable.id, login: staffTable.login, name: staffTable.name, role: staffTable.role };
  const [owner] = await db.insert(staffTable).values({ login: "owner@example.com", name: "Owner", passwordHash: "none", role: "owner" }).returning(person);
  const [helper] = await db.insert(staffTable).values({ login: "helper@example.com", name: "Helper", passwordHash: "none" }).returning(person);
  return { db, owner, helper };
}

/** A plain picture of one colour. */
const picture = (width: number, height: number, background = "#123d32") => sharp({ create: { width, height, channels: 3, background } });

/** A file that starts as an MP4 does and goes on with random bytes: the library looks at the beginning only. */
function film(bytes: number, brand = "isom"): Buffer {
  const file = randomBytes(bytes);
  file.writeUInt32BE(24, 0);
  file.write(`ftyp${brand}\0\0\x02\0isomiso2`, 4, "latin1");
  return file;
}

/** The beginning of a Matroska file, with the DocType given. */
const matroska = (docType: string) => {
  const entries = Buffer.concat([Buffer.from([0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x80 | docType.length]), Buffer.from(docType)]);
  return Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80 | entries.length]), entries, randomBytes(64)]);
};

const details = (uploadId: string, more: Partial<UploadDetails> = {}): UploadDetails => ({ uploadId, alt: { en: "A green tray on a table" }, caption: null, visualization: false, ...more });

const partsOf = (data: Buffer) => Array.from({ length: chunksOf(data.length) }, (_, position) => data.subarray(position * uploadLimits.chunkBytes, position * uploadLimits.chunkBytes + chunkLength(data.length, position)));

/** Starts an upload and sends all its parts, all at the same moment, as a browser may. Returns the upload's id. */
async function send(db: Database, staff: Staff, kind: "image" | "video", data: Buffer, type = kind === "image" ? "image/jpeg" : "video/mp4") {
  const started = await startUpload(db, staff, { kind, name: "file", type, size: data.length });
  assert.ok(started.ok, JSON.stringify(started));
  const sent = await Promise.all(partsOf(data).map((part, position) => addPart(db, staff, started.uploadId, position, part)));
  assert.ok(sent.every((result) => result === "ok"));
  return started.uploadId;
}

/** Sends a file and adds it to the library. */
async function add(db: Database, staff: Staff, kind: "image" | "video", data: Buffer, more: Partial<UploadDetails> = {}, type?: string) {
  const result = await finishUpload(db, staff, details(await send(db, staff, kind, data, type), more));
  assert.ok(result.ok, JSON.stringify(result));
  return result.item;
}

const keysOf = async (db: Database) => (await db.select({ key: storedFiles.key }).from(storedFiles).orderBy(storedFiles.key)).map((row) => row.key);

/* -------------------------------------------------------------------------- */
/* The rules: files, pictures, videos, descriptions.                           */
/* -------------------------------------------------------------------------- */

test("a chosen file is checked for its kind and size before it is sent", () => {
  const ask = (type: string, size: number, name = "file") => fileProblem({ type, size, name });
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    assert.equal(ask(type, 20 * MB), undefined, type);
    assert.equal(ask(type, 20 * MB + 1), "pictureTooBig", type);
  }
  for (const type of ["video/mp4", "video/webm"]) {
    assert.equal(ask(type, 40 * MB), undefined, type);
    assert.equal(ask(type, 40 * MB + 1), "videoTooBig", type);
  }
  for (const [type, name] of [["image/heic", "a.heic"], ["image/gif", "a.gif"], ["image/svg+xml", "a.svg"], ["video/quicktime", "a.mov"], ["application/pdf", "a.pdf"], ["", "notes"]]) assert.equal(ask(type, 10, name), "type", name);
  assert.equal(ask("image/png", 0), "empty");
  assert.equal(kindOfFile({ name: "Holiday.JPEG", type: "" }), "image", "the end of the name is used when the browser knows no type");
  assert.equal(kindOfFile({ name: "clip.webm", type: "application/octet-stream" }), "video");
  assert.equal(fileProblem({ kind: "image", name: "a.mp4", type: "video/mp4", size: 10 }), "notPicture");
  assert.equal(fileProblem({ kind: "video", name: "a.png", type: "image/png", size: 10 }), "notVideo");
  assert.match(uploadProblems.full, new RegExp(`\\b${libraryStorageCapBytes / MB} MB`), "the sentence names the real limit");
});

test("the description is required in English, and so is the choice between visualization and real piece", () => {
  const entry = { uploadId: randomUUID(), alt: { en: " A green tray " }, visualization: true };
  const parsed = finishSchema.safeParse({ ...entry, alt: { en: " A green tray ", hi: " ", gu: "ટ્રે" }, caption: { en: "" }, width: "wide", height: 720 });
  assert.ok(parsed.success);
  assert.deepEqual(parsed.data, { uploadId: entry.uploadId, alt: { en: "A green tray", gu: "ટ્રે" }, caption: null, visualization: true, width: undefined, height: 720 });
  const problem = (change: object) => {
    const result = finishSchema.safeParse({ ...entry, ...change });
    return result.success ? undefined : result.error.issues[0].message;
  };
  assert.match(problem({ alt: { en: " " } }) ?? "", /Describe it in English/);
  assert.match(problem({ alt: { en: "a" } }) ?? "", /Describe it in English/);
  assert.match(problem({ alt: { en: "", gu: "ટ્રે" } }) ?? "", /Describe it in English/);
  assert.equal(problem({ alt: { en: "x".repeat(300) } }), undefined);
  assert.match(problem({ alt: { en: "x".repeat(301) } }) ?? "", /300 characters/);
  assert.match(problem({ visualization: undefined }) ?? "", /Choose what it shows/);
  assert.match(problem({ visualization: "true" }) ?? "", /Choose what it shows/);
  assert.match(problem({ caption: { en: "", hi: "ट्रे" } }) ?? "", /caption in English/);
  assert.equal(problem({ poster: new Blob([new Uint8Array(2 * MB)]) }), undefined);
  assert.match(problem({ poster: new Blob([new Uint8Array(2 * MB + 1)]) }) ?? "", /still of this video/);

  const change = { id: randomUUID(), alt: { en: "A tray" }, caption: null, focalX: 33.4, focalY: 100 };
  assert.deepEqual(mediaDetailsSchema.parse(change), { ...change, focalX: 33 });
  assert.ok(!mediaDetailsSchema.safeParse({ ...change, focalY: 101 }).success);

  // What the form was opened with has to come along, and is not tidied: it is compared with what the library says.
  const seen = { alt: { en: " Old words " }, caption: null, focalX: 50, focalY: 50, visualization: true };
  assert.ok(!saveMediaSchema.safeParse(change).success);
  assert.deepEqual(saveMediaSchema.parse({ ...change, seen }).seen, seen);
  assert.ok(saveMediaSchema.safeParse({ ...change, seen: { ...seen, alt: { en: "" } }, overwrite: true }).success, "an item without a description can be given one");
  assert.ok(!saveMediaSchema.safeParse({ ...change, seen, overwrite: false }).success);
});

test("a picture is saved at the library's widths and never made larger", async () => {
  assert.deepEqual(copyWidths(4000), [640, 960, 1600]);
  assert.deepEqual(copyWidths(1601), [640, 960, 1600]);
  assert.deepEqual(copyWidths(1600), [640, 960, 1600]);
  assert.deepEqual(copyWidths(1000), [640, 960, 1000]);
  assert.deepEqual(copyWidths(960), [640, 960]);
  assert.deepEqual(copyWidths(640), [640]);
  assert.deepEqual(copyWidths(400), [400]);

  const made = await prepareCopies(await picture(2400, 1200).jpeg().toBuffer());
  assert.ok(made.ok);
  assert.deepEqual(made.copies.map((copy) => [copy.width, copy.height]), [[640, 320], [960, 480], [1600, 800]]);
  for (const copy of made.copies) {
    const saved = await sharp(copy.data).metadata();
    assert.deepEqual([saved.format, saved.width, saved.height], ["webp", copy.width, copy.height]);
  }
  const { data } = await sharp(made.copies[2].data).raw().toBuffer({ resolveWithObject: true });
  [0x12, 0x3d, 0x32].forEach((value, channel) => assert.ok(Math.abs(data[channel] - value) <= 4, "the colour stays"));
});

test("a picture must be a JPG, PNG or WebP by its contents, and at least 320 pixels a side", async () => {
  const problem = async (input: Buffer) => {
    const result = await prepareCopies(input);
    return result.ok ? undefined : result.problem;
  };
  assert.equal(await problem(await picture(320, 320).png().toBuffer()), undefined);
  assert.equal(await problem(await picture(320, 320).webp().toBuffer()), undefined);
  assert.equal(await problem(await picture(319, 900).png().toBuffer()), "tooSmall");
  assert.equal(await problem(await picture(900, 319).png().toBuffer()), "tooSmall");
  assert.equal(await problem(await picture(400, 400).gif().toBuffer()), "notPicture");
  assert.equal(await problem(await picture(400, 400).tiff().toBuffer()), "notPicture");
  assert.equal(await problem(await picture(400, 400).avif().toBuffer()), "notPicture");
  assert.equal(await problem(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"/>')), "notPicture");
  assert.equal(await problem(film(500)), "notPicture");
  assert.equal(await problem(Buffer.alloc(0)), "notPicture");
  assert.equal(await problem(await picture(400, 12_000).png().toBuffer()), undefined);
  assert.equal(await problem(await picture(1600, 17_000).png().toBuffer()), "tooNarrow");
  assert.equal(await problem(await picture(10_000, 6001).png().toBuffer()), "tooManyPixels");
  const noisy = await sharp({ create: { width: 800, height: 800, channels: 3, background: "#000", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg().toBuffer();
  assert.equal(await problem(noisy), undefined);
  assert.equal(await problem(noisy.subarray(0, noisy.length / 2)), "damaged", "half a picture is not a picture");
});

test("a file that does not begin as a picture is never opened to see what it is", async () => {
  // Opening this drawing takes the picture library several seconds, and a larger one half a minute.
  const rules = Array.from({ length: 3000 }, (_, index) => `.a${index} .b{fill:red}`).join("");
  const drawing = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><style>${rules}</style>${'<g class="b"/>'.repeat(8000)}</svg>`);
  const start = performance.now();
  assert.deepEqual(await prepareCopies(drawing), { ok: false, problem: "notPicture" });
  assert.equal(await preparePhoto(drawing), null);
  assert.ok(performance.now() - start < 1000, `refused after ${Math.round(performance.now() - start)} ms`);
});

test("a picture is turned the right way up, and what a phone hides in it is gone", async () => {
  const colour = [230, 60, 40];
  const photo = await picture(1000, 500, `rgb(${colour.join(", ")})`)
    .withMetadata({ orientation: 6 })
    .withExif({ IFD0: { Model: "A phone" }, IFD3: { GPSLatitude: "21/1 10/1 0/1", GPSLongitude: "72/1 49/1 0/1" } })
    .withIccProfile("p3")
    .jpeg({ quality: 100 })
    .toBuffer();
  const before = await sharp(photo).metadata();
  assert.ok(before.exif && before.orientation === 6);
  const inFile = await sharp(photo).keepIccProfile().raw().toBuffer();
  assert.ok(colour[0] - inFile[0] > 10, "the file holds the numbers of another colour space");
  const made = await prepareCopies(photo);
  assert.ok(made.ok);
  assert.deepEqual(made.copies.map((copy) => [copy.width, copy.height]), [[500, 1000]], "its width is counted after turning it");
  const after = await sharp(made.copies[0].data).metadata();
  assert.deepEqual([after.exif, after.icc, after.xmp, after.orientation], [undefined, undefined, undefined, undefined]);
  // The colours of an iPhone are written in another way (Display P3). Without turning them into the web's own they would all look dull.
  const pixels = await sharp(made.copies[0].data).raw().toBuffer();
  colour.forEach((value, channel) => assert.ok(Math.abs(pixels[channel] - value) <= 4, `the colour stays: ${[...pixels.subarray(0, 3)].join(", ")}`));
  // A picture is also too small when only its turned shape is.
  const narrow = await prepareCopies(await picture(900, 300).withMetadata({ orientation: 8 }).jpeg().toBuffer());
  assert.deepEqual(narrow, { ok: false, problem: "tooSmall" });
});

test("a video's type is decided by its first bytes", () => {
  for (const brand of ["isom", "mp42", "avc1", "M4V ", "iso6"]) assert.equal(videoType(film(64, brand))?.contentType, "video/mp4", brand);
  for (const brand of ["qt  ", "heic", "avif", "M4A ", "crx "]) assert.equal(videoType(film(64, brand)), undefined, brand);
  assert.equal(videoType(matroska("webm"))?.contentType, "video/webm");
  assert.equal(videoType(matroska("matroska")), undefined, "another Matroska file");
  assert.equal(videoType(matroska("webm").subarray(0, 14)), undefined, "cut off before the word is complete");
  assert.equal(videoType(Buffer.from("<html><script>alert(1)</script></html>")), undefined);
  assert.equal(videoType(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])), undefined);
  assert.equal(videoType(Buffer.alloc(0)), undefined);
});

/** One box of an MP4. With `long`, its length is written in the eight bytes after its name. */
function box(name: string, held: Buffer | Buffer[], long = false): Buffer {
  const body = Array.isArray(held) ? Buffer.concat(held) : held;
  const head = Buffer.alloc(long ? 16 : 8);
  head.writeUInt32BE(long ? 1 : 8 + body.length, 0);
  head.write(name, 4, "latin1");
  if (long) head.writeBigUInt64BE(BigInt(16 + body.length), 8);
  return Buffer.concat([head, body]);
}

const place = "+21.1702+072.8311/";
/** What a phone notes of a place in a film. */
const placeNote = box("udta", box("\xa9xyz", Buffer.from(`\0\x12\x15\xc7${place}`, "latin1")));

test("the notes in an MP4 are found wherever they lie, and nothing else is touched", async () => {
  const track = (notes: Buffer[]) => box("trak", [box("tkhd", randomBytes(84)), ...notes, box("mdia", box("udta", Buffer.from("not notes")))]);
  const index = box("moov", [box("mvhd", randomBytes(100)), track([box("meta", Buffer.from(place))]), track([]), placeNote, box("uuid", Buffer.from(place), true)], true);
  const sound = Buffer.from(`sound and pictures udta ${place}`);
  const film = Buffer.concat([box("ftyp", Buffer.from("isom\0\0\x02\0isomiso2", "latin1")), box("meta", Buffer.from(place)), box("mdat", sound), index, box("udta", Buffer.alloc(0))]);
  const clean = Buffer.from(film);
  const read = async (start: number, end: number) => film.subarray(start, end);
  for (const { start, end, data } of await withoutNotes(read, film.length)) Buffer.concat([data, Buffer.alloc(end - start - data.length)]).copy(clean, start);

  const names = (file: Buffer) => file.toString("latin1").match(/udta|meta|uuid|free|mdia|tkhd|mvhd|moov|trak/g)?.join(" ");
  assert.equal(names(film), "meta udta moov mvhd trak tkhd meta mdia udta trak tkhd mdia udta udta uuid udta");
  assert.equal(names(clean), "free udta moov mvhd trak tkhd free mdia udta trak tkhd mdia udta free free free");
  assert.equal(clean.toString("latin1").split(place).length - 1, 1, "only what belongs to the sound is left");
  assert.ok(clean.includes(sound) && clean.length === film.length);
  assert.deepEqual(await withoutNotes(async (start, end) => clean.subarray(start, end), clean.length), [], "nothing is left to take out");

  // Files that are not built like a film end the search, and so does a box that says it is longer than the file.
  for (const odd of [Buffer.alloc(0), Buffer.from("ftyp"), Buffer.alloc(64), randomBytes(5000)]) assert.deepEqual(await withoutNotes(async (start, end) => odd.subarray(start, end), odd.length), []);
  const cut = Buffer.concat([Buffer.from([0, 0, 255, 255]), Buffer.from("udta"), Buffer.from(place)]);
  assert.deepEqual((await withoutNotes(async (start, end) => cut.subarray(start, end), cut.length)).map(({ start, end }) => [start, end]), [[4, 8], [8, cut.length]]);
});

/* -------------------------------------------------------------------------- */
/* Sending a file in parts and adding it.                                      */
/* -------------------------------------------------------------------------- */

test("a picture sent in parts becomes a library item with its copies, and nothing of the original stays", async () => {
  const { db, helper } = await studio();
  // Random pixels hardly shrink, so this PNG really takes more than one part.
  const photo = await sharp(randomBytes(1300 * 700 * 3), { raw: { width: 1300, height: 700, channels: 3 } }).png().toBuffer();
  assert.ok(chunksOf(photo.length) === 2);
  const uploadId = await send(db, helper, "image", photo, "image/png");
  assert.equal((await storageUse(db, helper)).usedBytes, photo.length, "a waiting file counts with its full size");

  const result = await finishUpload(db, helper, details(uploadId, { caption: { en: "On the workbench" }, visualization: true }));
  assert.ok(result.ok && !result.again);
  const { item } = result;
  const copies = [640, 960, 1300].map((width) => ({ width, storageKey: `media/${item.id}/${width}.webp` }));
  const [row] = await db.select().from(media).where(eq(media.id, item.id));
  assert.deepEqual(row.variants, copies);
  assert.deepEqual([row.kind, row.url, row.storageKey, row.contentType, row.width, row.height, row.createdBy], ["image", null, copies[2].storageKey, "image/webp", 1300, 700, helper.id]);
  assert.deepEqual(await keysOf(db), copies.map((copy) => copy.storageKey).sort());
  assert.equal(await db.$count(storedFileChunks), 0);
  assert.equal(row.bytes, await storedBytes(db));

  assert.deepEqual(item, {
    id: uploadId,
    kind: "image",
    src: `/uploads/${item.id}/1300.webp`,
    srcSet: `/uploads/${item.id}/640.webp 640w, /uploads/${item.id}/960.webp 960w, /uploads/${item.id}/1300.webp 1300w`,
    alt: { en: "A green tray on a table" },
    caption: { en: "On the workbench" },
    visualization: true,
    width: 1300,
    height: 700,
    bytes: row.bytes,
    contentType: "image/webp",
    focalX: 50,
    focalY: 50,
    source: "upload",
    createdAt: row.createdAt,
    createdByName: "Helper",
    useCount: 0,
    usedIn: [],
    canEdit: true,
    earlierIn: [],
  });
});

test("a video sent in parts is kept byte for byte, with its still, and can be read from any point", async () => {
  const { db, owner } = await studio();
  const data = film(5 * MB + 321);
  const poster = await picture(1280, 720).jpeg().toBuffer();
  const item = await add(db, owner, "video", data, { poster, width: 1280, height: 99_999 });
  assert.deepEqual([item.kind, item.contentType, item.bytes, item.width, item.height], ["video", "video/mp4", data.length, 1280, 8192]);
  assert.equal(item.videoSrc, `/uploads/${item.id}/video.mp4`);
  assert.equal(item.src, `/uploads/${item.id}/1280.webp`);

  const key = `media/${item.id}/video.mp4`;
  assert.deepEqual(await fileInfo(db, key), { contentType: "video/mp4", bytes: data.length, chunks: 3, chunkBytes: 2 * MB });
  assert.ok((await readFile(db, key))?.data.equals(data));
  for (const [start, end] of [[0, 1], [0, 2 * MB], [2 * MB - 1, 2 * MB + 1], [2 * MB, 4 * MB], [1, data.length], [4 * MB + 5, data.length], [data.length - 1, data.length + 50], [-5, 3]]) {
    assert.ok((await readFileRange(db, key, start, end))?.equals(data.subarray(Math.max(start, 0), end)), `${start} to ${end}`);
  }
  assert.equal((await readFileRange(db, key, data.length, data.length + 5))?.length, 0);
  assert.equal(await readFileRange(db, "media/nothing", 0, 5), undefined);

  const webm = await add(db, owner, "video", matroska("webm"), {}, "video/mp4");
  assert.equal(webm.contentType, "video/webm", "the bytes decide, not what the browser said");
  assert.deepEqual([webm.src, webm.videoSrc, webm.width], [null, `/uploads/${webm.id}/video.webm`, null], "a video without a still is allowed");
  const withBadStill = await add(db, owner, "video", film(900), { poster: Buffer.from("not a picture") });
  assert.equal(withBadStill.src, null, "a still that cannot be used is left out");
});

test("a film does not tell where it was taken, also when that is written across two parts", async () => {
  const { db, helper } = await studio();
  const beginning = box("ftyp", Buffer.from("isom\0\0\x02\0isomiso2", "latin1"));
  // The name of the notes begins two bytes before the second part does.
  const sound = box("mdat", randomBytes(2 * MB - beginning.length - 8 - 8 - 6));
  const data = Buffer.concat([beginning, sound, box("moov", [placeNote, box("trak", randomBytes(600))])]);
  assert.equal(data.indexOf("udta"), 2 * MB - 2);
  const item = await add(db, helper, "video", data);

  const served = await serveUpload(db, new Request(`https://rivya.example${item.videoSrc}`), { id: item.id, file: "video.mp4" });
  const kept = Buffer.from(await served.arrayBuffer());
  const notes = data.indexOf("udta");
  assert.ok(data.includes(place) && !kept.includes(place));
  assert.equal(kept.toString("latin1", notes, notes + 4), "free");
  const end = notes - 4 + placeNote.length;
  assert.ok(kept.subarray(0, notes).equals(data.subarray(0, notes)) && kept.subarray(end).equals(data.subarray(end)), "the film itself is as it was sent");
  assert.ok(kept.subarray(notes + 4, end).every((byte) => byte === 0));
});

test("parts: missing, sent again, of the wrong size, outside the plan, and from someone else", async () => {
  const { db, owner, helper } = await studio();
  const data = film(4 * MB + 100);
  const [first, second, third] = partsOf(data);
  const started = await startUpload(db, helper, { kind: "video", name: "a.mp4", type: "video/mp4", size: data.length });
  assert.ok(started.ok);
  const { uploadId, chunkBytes, chunks } = started;
  assert.deepEqual([chunkBytes, chunks], [2 * MB, 3]);

  assert.equal(await addPart(db, helper, uploadId, 0, film(2 * MB)), "ok");
  assert.equal(await addPart(db, helper, uploadId, 2, third), "ok");
  assert.equal(await addPart(db, helper, uploadId, 2, first), "size");
  assert.equal(await addPart(db, helper, uploadId, 1, second.subarray(1)), "size");
  for (const position of [-1, 3, 0.5, Number.NaN]) assert.equal(await addPart(db, helper, uploadId, position, first), "unknown", String(position));
  assert.equal(await addPart(db, helper, randomUUID(), 0, first), "unknown");
  assert.equal(await addPart(db, helper, "../orders", 0, first), "unknown");

  // Only the person who started it may go on with it, the owner included.
  assert.equal(await addPart(db, owner, uploadId, 1, second), "unknown");
  assert.deepEqual(await finishUpload(db, owner, details(uploadId)), { ok: false, problem: "unknown" });
  assert.equal(await cancelUpload(db, owner, uploadId), "cancelled");

  assert.deepEqual(await finishUpload(db, helper, details(uploadId)), { ok: false, problem: "missing", missing: [1] });
  assert.equal(await addPart(db, helper, uploadId, 1, second), "ok");
  // The first part was not the right one. Sent again, at the same moment as a third copy of it, it is replaced.
  assert.deepEqual(await Promise.all([addPart(db, helper, uploadId, 0, first), addPart(db, helper, uploadId, 0, first)]), ["ok", "ok"]);
  const result = await finishUpload(db, helper, details(uploadId));
  assert.ok(result.ok);
  assert.ok((await readFile(db, `media/${uploadId}/video.mp4`))?.data.equals(data));

  // Finished: nothing can be added to it or taken from it any more.
  assert.equal(await addPart(db, helper, uploadId, 0, film(2 * MB)), "unknown");
  assert.equal(await cancelUpload(db, helper, uploadId), "finished");
  assert.ok((await readFile(db, `media/${uploadId}/video.mp4`))?.data.equals(data));
});

test("an upload finished twice is one item, also at the same moment", async () => {
  const { db, owner, helper } = await studio();
  const photo = await picture(700, 700).jpeg().toBuffer();
  const uploadId = await send(db, helper, "image", photo);
  const both = await Promise.all([finishUpload(db, helper, details(uploadId)), finishUpload(db, helper, details(uploadId))]);
  assert.ok(both.every((result) => result.ok && result.item.id === uploadId));
  assert.deepEqual(both.map((result) => result.ok && result.again).sort(), [false, true]);
  assert.ok(both.every((result) => result.ok && !result.corrected));

  // The answer got lost, and what was written is put right before trying again: that is what counts.
  const later = await finishUpload(db, helper, details(uploadId, { alt: { en: "Other words" }, caption: { en: "Said since" }, visualization: true }));
  assert.ok(later.ok && later.again && later.corrected);
  assert.deepEqual([later.item.alt, later.item.caption, later.item.visualization], [{ en: "Other words" }, { en: "Said since" }, true]);
  // Not any more once somebody else has changed it, or once it is used.
  await logMediaEdit(db, owner, uploadId, "The owner's words");
  const tooLate = await finishUpload(db, helper, details(uploadId));
  assert.ok(tooLate.ok && tooLate.again && !tooLate.corrected && tooLate.item.alt.en === "Other words");
  const usedId = await send(db, helper, "image", photo);
  assert.ok((await finishUpload(db, helper, details(usedId))).ok);
  await db.insert(blogPosts).values({ slug: "a", title: { en: "x" }, coverId: usedId });
  const used = await finishUpload(db, helper, details(usedId, { visualization: true }));
  assert.ok(used.ok && !used.corrected && !used.item.visualization);
  await db.delete(blogPosts);
  assert.ok((await deleteMedia(db, owner, usedId)).ok);
  assert.deepEqual(await finishUpload(db, owner, details(uploadId)), { ok: false, problem: "unknown" });

  const filmId = await send(db, owner, "video", film(3 * MB));
  const films = await Promise.all([finishUpload(db, owner, details(filmId)), finishUpload(db, owner, details(filmId))]);
  assert.ok(films.every((result) => result.ok));
  assert.equal(await db.$count(media), 2);
  assert.deepEqual(await keysOf(db), [`media/${filmId}/video.mp4`, `media/${uploadId}/640.webp`, `media/${uploadId}/700.webp`].sort());
});

test("a file that is not what it says is refused when it is finished, and does not stay", async () => {
  const { db, helper } = await studio();
  const refused = async (kind: "image" | "video", data: Buffer) => {
    const result = await finishUpload(db, helper, details(await send(db, helper, kind, data)));
    return result.ok ? undefined : result.problem;
  };
  assert.equal(await refused("image", Buffer.from("<script>alert(1)</script>")), "notPicture");
  assert.equal(await refused("image", film(1000)), "notPicture");
  assert.equal(await refused("image", await picture(300, 900).png().toBuffer()), "tooSmall");
  assert.equal(await refused("video", await picture(900, 900).png().toBuffer()), "notVideo");
  assert.equal(await refused("video", film(1000, "qt  ")), "notVideo");
  assert.deepEqual(await keysOf(db), []);
  assert.equal(await db.$count(media), 0);
  assert.deepEqual(await startUpload(db, helper, { kind: "image", name: "a.jpg", type: "image/jpeg", size: 20 * MB + 1 }), { ok: false, problem: "pictureTooBig" });
  assert.deepEqual(await finishUpload(db, helper, details("not an id")), { ok: false, problem: "unknown" });
});

test("the room for files, the files one person may have waiting, and tidying up what was left", async () => {
  const { db, owner, helper } = await studio();
  const start = (staff: Staff, size: number, now?: Date) => startUpload(db, staff, { kind: "video", name: "a.mp4", type: "video/mp4", size }, now);
  const takeUp = (key: string, bytes: number) => db.insert(storedFiles).values({ key, contentType: "image/webp", bytes, data: Buffer.alloc(0) });

  // Customers' photos take up all but 3 MB of the room for uploads.
  assert.deepEqual(await storageUse(db, helper), { usedBytes: 0, capBytes: 250 * MB });
  await takeUp("orders/1/a.webp", libraryStorageCapBytes - 3 * MB);
  assert.deepEqual(await start(helper, 3 * MB + 1), { ok: false, problem: "full" });
  const data = film(2 * MB);
  const still = await picture(900, 600).jpeg().toBuffer();
  const uploadId = await send(db, helper, "video", data);
  assert.deepEqual(await start(owner, 2 * MB), { ok: false, problem: "full" }, "a waiting file takes up room too");

  // With no room left for uploads, customers can still send photos: the last 50 MB are theirs.
  await takeUp("orders/2/a.webp", MB);
  assert.deepEqual(await start(owner, 1), { ok: false, problem: "full" });
  assert.ok(await customerPhotosFit(db, 50 * MB));
  assert.ok(!(await customerPhotosFit(db, 50 * MB + 1)));
  assert.equal(privateStorageCapBytes, 300 * MB);

  // A film with a still takes up more than it did while it waited, so it has to fit. Without one it takes no more.
  assert.deepEqual(await finishUpload(db, helper, details(uploadId, { poster: still })), { ok: false, problem: "full" });
  assert.ok((await finishUpload(db, helper, details(uploadId))).ok, "the file waited");
  await db.delete(storedFiles).where(like(storedFiles.key, "orders/%"));

  // A picture that frees room is never refused, however full it is by then.
  const large = await sharp(randomBytes(1300 * 700 * 3), { raw: { width: 1300, height: 700, channels: 3 } }).png().toBuffer();
  const photoId = await send(db, helper, "image", large);
  await takeUp("orders/3/a.webp", 290 * MB);
  const before = await storedBytes(db);
  assert.ok((await finishUpload(db, helper, details(photoId))).ok);
  assert.ok((await storedBytes(db)) < before);
  await db.delete(storedFiles).where(eq(storedFiles.key, "orders/3/a.webp"));
  assert.ok((await deleteMedia(db, owner, photoId)).ok);

  const started = await Promise.all(Array.from({ length: 12 }, () => start(helper, 100)));
  assert.equal(started.filter((result) => result.ok).length, 10);
  assert.ok(started.every((result) => result.ok || result.problem === "many"));
  const owners = await start(owner, 100);
  assert.ok(owners.ok, "each person has ten of their own");

  // Left for less than a day, a file may still be on its way. After that it goes when anyone starts an upload, whoever sent it: they may never come back. What is in the library stays.
  const fresh = await start(owner, 100, new Date(Date.now() + 23 * 60 * 60 * 1000));
  assert.ok(fresh.ok);
  assert.equal((await keysOf(db)).length, 13);
  const next = await start(owner, 100, new Date(Date.now() + 24 * 60 * 60 * 1000 + 60_000));
  assert.ok(next.ok);
  assert.deepEqual(await keysOf(db), [`media/${uploadId}/video.mp4`, `uploads/pending/${owner.id}/${next.uploadId}`]);

  assert.equal(await cancelUpload(db, owner, next.uploadId), "cancelled");
  assert.equal(await cancelUpload(db, owner, next.uploadId), "cancelled", "taking it back twice is no problem");
  assert.ok(!(await keysOf(db)).some((key) => key.includes(next.uploadId)));
});

test("the address for parts: only from this site, only the bytes expected", async () => {
  const { db, owner, helper } = await studio();
  const data = film(2 * MB + 10);
  const [first, second] = partsOf(data);
  const started = await startUpload(db, helper, { kind: "video", name: "a.mp4", type: "video/mp4", size: data.length });
  assert.ok(started.ok);
  const { uploadId } = started;
  const own = { host: "rivya.example", origin: "https://rivya.example", "sec-fetch-site": "same-origin" };
  const put = async (body: BodyInit, { headers = own, position = "0", id = uploadId, staff = helper }: { headers?: Record<string, string>; position?: string; id?: string; staff?: Staff } = {}) => {
    const request = new Request(`https://rivya.example/studio/files/upload/${id}/${position}`, { method: "PUT", body, headers, duplex: "half" } as RequestInit);
    const response = await receivePart(db, staff, request, { uploadId: id, position });
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const answer = (await response.json()) as { ok: boolean; error?: string };
    assert.equal(answer.ok, response.ok);
    assert.equal(typeof answer.error, response.ok ? "undefined" : "string");
    return response.status;
  };
  const part = new Uint8Array(first);

  assert.equal(await put(part, { headers: { ...own, origin: "https://elsewhere.example" } }), 403);
  assert.equal(await put(part, { headers: { ...own, origin: "null" } }), 403);
  assert.equal(await put(part, { headers: { host: own.host } }), 403, "a browser always says where it sends from");
  assert.equal(await put(part, { headers: { ...own, "sec-fetch-site": "cross-site" } }), 403);
  assert.equal(await put(part, { headers: { ...own, "sec-fetch-site": "same-site" } }), 403);
  assert.equal(await db.$count(storedFileChunks), 0);

  assert.equal(await put(part, { position: "2" }), 404);
  assert.equal(await put(part, { position: "-1" }), 404);
  assert.equal(await put(part, { position: "1e0" }), 404);
  assert.equal(await put(part, { id: "x" }), 404);
  assert.equal(await put(part, { staff: owner }), 404);
  assert.equal(await put(part.subarray(1)), 400);
  assert.equal(await put(new Uint8Array(2 * MB + 1)), 413);

  // A body without end is not read to its end.
  let sent = 0;
  const endless = new ReadableStream<Uint8Array>({ pull: (controller) => void controller.enqueue(new Uint8Array((sent += 1) && 256 * 1024)) });
  assert.equal(await put(endless, { headers: { ...own, "content-length": "10" } }), 413);
  assert.ok(sent <= 12, `${sent} pieces were read`);
  const broken = new ReadableStream<Uint8Array>({ pull: (controller) => controller.error(new Error("gone")) });
  assert.equal(await put(broken), 400);

  assert.equal(await put(part), 200);
  assert.equal(await put(new Uint8Array(second), { position: "1", headers: { ...own, host: "function.internal", "x-forwarded-host": "rivya.example" } }), 200, "behind a host's own front server");
  const result = await finishUpload(db, helper, details(uploadId));
  assert.ok(result.ok);
  assert.equal(await put(part), 404, "a finished upload takes nothing more");
  assert.ok((await readFile(db, `media/${uploadId}/video.mp4`))?.data.equals(data));
});

/* -------------------------------------------------------------------------- */
/* The public address.                                                         */
/* -------------------------------------------------------------------------- */

test("visitors get an upload's files, and nothing else", async () => {
  const { db, owner } = await studio();
  const item = await add(db, owner, "image", await picture(800, 600).jpeg().toBuffer());
  const ask = (address: string, { method = "GET", headers = {} }: { method?: string; headers?: Record<string, string> } = {}) => {
    const [id, file] = address.split("/").slice(-2);
    return serveUpload(db, new Request(`https://rivya.example/uploads/${id}/${file}`, { method, headers }), { id, file });
  };

  const found = await ask(item.src!);
  const bytes = Buffer.from(await found.arrayBuffer());
  assert.equal(found.status, 200);
  assert.ok(bytes.equals((await readFile(db, `media/${item.id}/800.webp`))!.data));
  assert.deepEqual(
    ["content-type", "content-length", "cache-control", "x-content-type-options", "content-disposition"].map((name) => found.headers.get(name)),
    ["image/webp", String(bytes.length), "public, max-age=31536000, s-maxage=604800, immutable", "nosniff", "inline"],
  );
  const head = await ask(item.src!, { method: "HEAD" });
  assert.deepEqual([head.status, head.headers.get("content-length"), (await head.arrayBuffer()).byteLength], [200, String(bytes.length), 0]);
  assert.equal((await ask(item.src!, { headers: { "if-none-match": found.headers.get("etag")! } })).status, 304);

  // An order's photos, an upload still on its way, and a library row that wrongly names a file of an order.
  await saveOrder(db, { productId: null, productName: "Custom piece", priceInr: null, locale: "en", photos: [{ data: bytes, contentType: "image/webp", width: 800, height: 600 }], answers: [], notes: "", quantity: 1, name: "A", phone: "919876543210", addressLine1: "x", addressLine2: "", city: "Surat", state: "Gujarat", pincode: "395007" });
  const [photo] = await db.select().from(orderPhotos);
  assert.ok(await readFile(db, photo.storageKey), "the order's photo is stored as before");
  const [, orderId, photoFile] = photo.storageKey.split("/");
  const waiting = await send(db, owner, "image", await picture(800, 600).jpeg().toBuffer());
  const wrong = randomUUID();
  await db.insert(media).values({ id: wrong, storageKey: photo.storageKey, alt: { en: "x" }, contentType: "image/webp", variants: [{ width: 800, storageKey: photo.storageKey }] });
  // Files in the right place that no library item names.
  await storeFile(db, { key: `media/${item.id}/900.webp`, contentType: "image/webp", data: bytes });
  await storeFile(db, { key: `media/${orderId}/900.webp`, contentType: "image/webp", data: bytes });
  for (const address of [`${item.id}/900.webp`, `${orderId}/900.webp`, `${orderId}/${photoFile}`, `${orderId}/800.webp`, `${photo.id}/800.webp`, `${wrong}/${photoFile}`, `${wrong}/800.webp`, `${waiting}/800.webp`, `${item.id}/640.png`, `${item.id}/641.webp`, `${item.id}/video.mp4`, `${item.id}/..%2f800.webp`, `${randomUUID()}/800.webp`, "x/800.webp"]) {
    const missing = await ask(address);
    assert.deepEqual([missing.status, missing.headers.get("cache-control")], [404, "no-store"], address);
  }
  const { items } = await listMedia(db, owner);
  assert.ok(!items.some((entry) => entry.id !== wrong && JSON.stringify(entry).includes(orderId)), "an order's photo is not in the library");
  assert.equal((await searchMedia(db, owner)).length, 2);
});

test("a video is answered in ranges, at most 6 MB at a time", async () => {
  const { db, owner } = await studio();
  const data = film(8 * MB + 777);
  const item = await add(db, owner, "video", data);
  const ask = (headers: Record<string, string> = {}, method = "GET") =>
    serveUpload(db, new Request(`https://rivya.example${item.videoSrc}`, { method, headers }), { id: item.id, file: "video.mp4" });
  const range = async (asked: string, start: number, end: number) => {
    const response = await ask({ range: asked });
    const body = Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, 206, asked);
    assert.equal(response.headers.get("content-range"), `bytes ${start}-${end}/${data.length}`, asked);
    assert.equal(response.headers.get("content-length"), String(end - start + 1), asked);
    assert.ok(body.equals(data.subarray(start, end + 1)), asked);
    assert.equal(response.headers.get("cache-control"), "private, max-age=31536000, immutable", "the visitor's own browser keeps it. A shared cache must not keep a part as if it were the whole");
    assert.equal(response.headers.get("etag"), `"${item.id}/video.mp4"`, "without it a browser keeps no part");
  };
  await range("bytes=0-1", 0, 1);
  await range("bytes=0-", 0, 6 * MB - 1);
  await range(`bytes=${2 * MB - 3}-${2 * MB + 2}`, 2 * MB - 3, 2 * MB + 2);
  await range(`bytes=${2 * MB - 3}-`, 2 * MB - 3, 8 * MB - 4);
  await range(`bytes=${4 * MB}-`, 4 * MB, data.length - 1);
  // Chrome keeps a film for the next visit only when its second question is answered in full. It is for one of the size the uploader advises.
  await range(`bytes=${6 * MB}-${data.length - 1}`, 6 * MB, data.length - 1);
  await range("bytes=-5", data.length - 5, data.length - 1);
  await range(`bytes=${data.length - 1}-999999999`, data.length - 1, data.length - 1);

  for (const impossible of [`bytes=${data.length}-`, "bytes=-0"]) {
    const response = await ask({ range: impossible });
    assert.deepEqual([response.status, response.headers.get("content-range")], [416, `bytes */${data.length}`], impossible);
  }
  const whole: Record<string, string>[] = [{}, { range: "bytes=5-2" }, { range: "bytes=0-1,4-5" }, { range: "lines=1-2" }, { range: "bytes=0-1", "if-range": '"another"' }];
  for (const headers of whole) {
    const response = await ask(headers);
    assert.deepEqual([response.status, response.headers.get("accept-ranges"), response.headers.get("content-length"), response.headers.get("content-type")], [200, "bytes", String(data.length), "video/mp4"]);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(data));
  }
  const again = await ask({ range: "bytes=0-1", "if-range": `"${item.id}/video.mp4"` });
  assert.equal(again.status, 206);
  const head = await ask({}, "HEAD");
  assert.deepEqual([head.status, head.headers.get("accept-ranges"), head.headers.get("content-length"), head.body], [200, "bytes", String(data.length), null]);

  // A visitor who leaves stops the reading.
  const left = await ask();
  const reader = left.body!.getReader();
  assert.equal((await reader.read()).value?.length, 2 * MB);
  await reader.cancel();
});

test("the addresses of uploads are not treated as pages", () => {
  const isPage = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);
  assert.ok(!isPage(`/uploads/${randomUUID()}/960.webp`));
  assert.ok(!isPage(`/studio/files/upload/${randomUUID()}/0`), "it answers for itself when the login has ended");
  for (const path of ["/", "/shop", "/en/shop", "/studio", "/studio/media", "/studio/files/order/1"]) assert.ok(isPage(path), path);
});

/* -------------------------------------------------------------------------- */
/* The library.                                                                */
/* -------------------------------------------------------------------------- */

test("the library is listed, searched and filtered, and says where each item is used", async () => {
  const { db, owner, helper } = await studio({ withProducts: true });
  const siteFiles = await db.$count(media);
  const tray = await add(db, helper, "image", await picture(700, 700).jpeg().toBuffer(), { alt: { en: "A tray of 100% resin", hi: "रेज़िन ट्रे" }, caption: { en: "Poured in May" } });
  const clip = await add(db, owner, "video", film(900), { alt: { en: "The tray being poured" }, visualization: true });

  const all = await listMedia(db, helper);
  assert.equal(all.total, siteFiles + 2);
  assert.equal(all.items.length, 48);
  assert.deepEqual(all.items.slice(0, 2).map((item) => item.id), [clip.id, tray.id], "newest first");
  const last = await listMedia(db, helper, { page: Math.ceil(all.total / 50), perPage: 50 });
  assert.equal(last.items.length, all.total % 50 || 50);
  assert.deepEqual(await listMedia(db, helper, { page: 9999 }), { items: [], total: all.total });
  assert.equal((await listMedia(db, helper, { page: Number.NaN, perPage: 0 })).items.length, 1);

  const ids = async (filters: Parameters<typeof listMedia>[2]) => (await listMedia(db, helper, filters)).items.map((item) => item.id);
  assert.deepEqual(await ids({ source: "upload" }), [clip.id, tray.id]);
  assert.deepEqual(await ids({ kind: "video" }), [clip.id]);
  assert.equal((await listMedia(db, helper, { source: "site" })).total, siteFiles);
  assert.deepEqual(await ids({ source: "upload", visualization: false }), [tray.id]);
  assert.deepEqual(await ids({ search: "tray RESIN" }), [tray.id]);
  assert.deepEqual(await ids({ search: "100%" }), [tray.id]);
  assert.deepEqual(await ids({ search: "रेज़िन" }), [tray.id]);
  assert.deepEqual(await ids({ search: "poured may" }), [tray.id], "the caption is searched too");
  assert.equal((await listMedia(db, helper, { use: "used" })).total + (await listMedia(db, helper, { use: "unused" })).total, all.total);
  assert.deepEqual(await ids({ use: "unused", source: "upload" }), [clip.id, tray.id]);
  assert.deepEqual((await searchMedia(db, helper, { search: "tray" })).filter((found) => found.src?.startsWith("/uploads/")).map((found) => [found.id, found.src, found.srcSet]), [[tray.id, tray.src, tray.srcSet]], "the picker finds pictures, not videos");

  // One use in every kind of place. The product has the picture in its draft only.
  const product = await getStudioProduct(db, helper, "DP001");
  assert.ok(product);
  const mainPicture = await getMedia(db, helper, product.published.images[0].mediaId);
  assert.deepEqual(mainPicture?.usedIn, [{ type: "product", id: "DP001", label: product.published.name.en, href: "/studio/products/DP001", draftOnly: false }]);
  assert.deepEqual([mainPicture?.source, mainPicture?.bytes, mainPicture?.createdByName, mainPicture?.useCount], ["site", null, null, 1]);
  assert.ok((await saveProductDraft(db, helper, "DP001", product.version, { ...product.published, name: { en: "New name" }, images: [...product.published.images, { mediaId: tray.id, role: "gallery", alt: tray.alt }] })).ok);
  assert.deepEqual((await getMedia(db, helper, mainPicture!.id))?.usedIn, mainPicture!.usedIn, "a picture in the product and in its draft is one use, and visitors see it");
  const [collection] = await db.update(collections).set({ imageId: tray.id }).where(eq(collections.slug, "memory-art")).returning();
  const [creation] = await db.insert(creations).values({ slug: "a", title: { en: "Test entry one" }, status: "published" }).returning();
  await db.insert(creationImages).values({ creationId: creation.id, mediaId: tray.id });
  const [post] = await db.insert(blogPosts).values({ slug: "a", title: { en: "How a tray is made" }, coverId: tray.id }).returning();
  const [testimonial] = await db.insert(testimonials).values({ quote: { en: "x" }, authorName: "Test person one", source: "x", permission: "x", photoId: tray.id }).returning();
  const used = await getMedia(db, helper, tray.id);
  assert.deepEqual(used?.usedIn, [
    { type: "collection", id: collection.id, label: collection.name.en, href: "/studio/products/categories", draftOnly: false },
    { type: "creation", id: creation.id, label: "Test entry one", href: `/studio/creations/${creation.id}`, draftOnly: false },
    { type: "post", id: post.id, label: "How a tray is made", href: `/studio/pages/journal/${post.id}`, draftOnly: true },
    { type: "product", id: "DP001", label: product.published.name.en, href: "/studio/products/DP001", draftOnly: true },
    { type: "testimonial", id: testimonial.id, label: "Test person one", href: `/studio/testimonials/${testimonial.id}`, draftOnly: true },
  ]);
  assert.equal(used?.useCount, 5);
  assert.equal((await listMedia(db, helper, { source: "upload", use: "used" })).items[0].useCount, 5);
  assert.deepEqual(await ids({ source: "upload", use: "unused" }), [clip.id]);
  assert.equal(await getMedia(db, helper, randomUUID()), undefined);
  assert.equal(await getMedia(db, helper, "x"), undefined);

  // The pictures of the information pages are fixed, and still a use: under the page's own title once it has one.
  const [scene] = await db.select({ id: media.id }).from(media).where(eq(media.url, "/media/product-scene-001-16x9.webp"));
  const onPage = { type: "layout", id: "about", label: "about", href: null, draftOnly: false };
  assert.deepEqual((await getMedia(db, helper, scene.id))?.usedIn.filter((use) => use.type === "layout"), [onPage]);
  await db.insert(pages).values({ slug: "about", title: { en: "Our story" } });
  assert.deepEqual((await getMedia(db, helper, scene.id))?.usedIn.filter((use) => use.type === "layout"), [{ ...onPage, label: "Our story" }]);
  await db.delete(productImages).where(eq(productImages.mediaId, scene.id));
  assert.ok(!(await listMedia(db, helper, { source: "site", use: "unused" })).items.some((item) => item.id === scene.id));
});

test("an item says which earlier versions of a product show it", async () => {
  const { db, owner, helper } = await studio({ withProducts: true });
  const item = await add(db, owner, "image", await picture(700, 700).jpeg().toBuffer());
  const publish = async (images: ProductDoc["images"]) => {
    const product = await getStudioProduct(db, owner, "DP001");
    const draft = product && (await saveProductDraft(db, owner, "DP001", product.version, { ...product.published, images }));
    assert.ok(draft?.ok && (await publishProduct(db, owner, "DP001", draft.version)).ok);
    return product;
  };
  const before = await publish([{ mediaId: item.id, role: "gallery", alt: item.alt }]);
  await publish(before!.published.images);
  const found = await getMedia(db, helper, item.id);
  assert.deepEqual([found?.useCount, found?.earlierIn], [0, [{ type: "product", id: "DP001", label: before!.published.name.en }]]);
  assert.ok((await deleteMedia(db, owner, item.id)).ok, "it can be deleted all the same");
});

test("staff change an item until visitors see it, and the visualization mark is the owner's alone", async () => {
  const { db, owner, helper } = await studio({ withProducts: true });
  const item = await add(db, helper, "image", await picture(400, 400).png().toBuffer());
  const change = { alt: { en: "A round tray", gu: "ટ્રે" }, caption: { en: "Made in Surat" }, focalX: 10, focalY: 90 };
  assert.deepEqual(await updateMedia(db, helper, item.id, change), { ok: true });
  const saved = await getMedia(db, helper, item.id);
  assert.deepEqual([saved?.alt, saved?.caption, saved?.focalX, saved?.focalY, saved?.visualization, saved?.canEdit], [change.alt, change.caption, 10, 90, false, true]);
  assert.deepEqual(await updateMedia(db, helper, item.id, { ...change, alt: { en: "Other" }, visualization: true }), { ok: false, reason: "forbidden" });
  assert.equal((await getMedia(db, helper, item.id))?.alt.en, "A round tray", "nothing of a refused change is saved");
  assert.deepEqual(await updateMedia(db, owner, item.id, { ...change, caption: null, visualization: true }), { ok: true });
  assert.deepEqual([(await getMedia(db, owner, item.id))?.visualization, (await getMedia(db, owner, item.id))?.caption], [true, null]);
  assert.deepEqual(await updateMedia(db, owner, randomUUID(), change), { ok: false, reason: "unknown" });
  assert.deepEqual(await updateMedia(db, helper, randomUUID(), change), { ok: false, reason: "unknown" });

  // In a saved draft it is not on the website yet. Once it is published, only the owner may change it.
  const product = await getStudioProduct(db, helper, "DP001");
  assert.ok(product);
  const draft = await saveProductDraft(db, helper, "DP001", product.version, { ...product.published, images: [{ mediaId: item.id, role: "gallery", alt: change.alt, libraryAlt: change.alt }] });
  assert.ok(draft.ok);
  assert.equal((await getMedia(db, helper, item.id))?.canEdit, true);
  assert.deepEqual(await updateMedia(db, helper, item.id, change), { ok: true });
  assert.ok((await publishProduct(db, owner, "DP001", draft.version)).ok);
  assert.deepEqual([(await getMedia(db, helper, item.id))?.canEdit, (await getMedia(db, owner, item.id))?.canEdit], [false, true]);
  const mine = { ...change, alt: { en: "The helper's words" } };
  assert.deepEqual(await updateMedia(db, helper, item.id, mine), { ok: false, reason: "onWebsite" });
  assert.deepEqual((await getMedia(db, helper, item.id))?.alt, change.alt);
  assert.deepEqual(await updateMedia(db, owner, item.id, mine), { ok: true });
});

test("the second of two people who change one item is told who was first, and nothing is lost", async () => {
  const { db, owner, helper } = await studio();
  const item = await add(db, helper, "image", await picture(400, 400).png().toBuffer());
  const opened: MediaSeen = { alt: item.alt, caption: item.caption, focalX: item.focalX, focalY: item.focalY, visualization: item.visualization };
  const words = (en: string) => ({ alt: { en }, caption: null, focalX: 50, focalY: 50 });
  const reads = async () => (await getMedia(db, owner, item.id))?.alt.en;
  /** Saves as the action does, with its activity line. */
  const save = async (staff: Staff, details: Parameters<typeof updateMedia>[3], seen?: MediaSeen) => {
    const result = await updateMedia(db, staff, item.id, details, seen);
    if (result.ok) await logMediaEdit(db, staff, item.id, details.alt.en);
    return result;
  };

  assert.deepEqual(await save(helper, words("The helper's words"), opened), { ok: true });
  const start = Date.now();
  const refused = await save(owner, words("The owner's words"), opened);
  assert.ok(!refused.ok && refused.reason === "conflict");
  assert.equal(refused.by, "Helper", "not the person who added it, and not nobody");
  assert.ok(Math.abs(Date.parse(refused.at) - start) < 60_000 && refused.at.endsWith("Z"));
  assert.equal(await reads(), "The helper's words");

  // Each thing on the page counts: a caption, the point to keep in view, and what it shows.
  const now = { ...opened, alt: { en: "The helper's words" } };
  const elsewhere: Partial<MediaSeen>[] = [{ caption: { en: "Another" } }, { focalX: 51 }, { focalY: 49 }, { visualization: true }, { alt: { en: "The helper's words", hi: "ट्रे" } }];
  for (const seen of elsewhere) assert.equal((await save(owner, words("The owner's words"), { ...now, ...seen })).ok, false, JSON.stringify(seen));
  // An empty text and one left out are the same.
  assert.deepEqual(await save(owner, words("The owner's words"), { ...now, alt: { ...now.alt, hi: "" }, caption: { en: "" } }), { ok: true });

  // The answer got lost and the same is sent again: it is saved already, which is no conflict.
  assert.deepEqual(await save(owner, words("The owner's words"), now), { ok: true });

  // "Save mine anyway".
  const again = await save(helper, words("Mine"), now);
  assert.ok(!again.ok && again.reason === "conflict" && again.by === "Owner");
  assert.deepEqual(await save(helper, words("Mine")), { ok: true });
  assert.equal(await reads(), "Mine");

  // A change whose line is missing is still a change.
  await db.execute(sql`delete from activity_log`);
  const unnamed = await save(owner, words("x"), now);
  assert.ok(!unnamed.ok && unnamed.reason === "conflict" && unnamed.by === "Someone else" && !Number.isNaN(Date.parse(unnamed.at)));
});

test("only an upload that is used nowhere can be deleted, by the owner, and its files go with it", async () => {
  const { db, owner, helper } = await studio({ withProducts: true });
  const photo = await picture(700, 700).jpeg().toBuffer();
  const item = await add(db, helper, "image", photo);
  const other = await add(db, helper, "video", film(2 * MB + 5), { poster: photo });
  const product = await getStudioProduct(db, helper, "DP001");
  assert.ok(product);

  assert.deepEqual(await deleteMedia(db, helper, item.id), { ok: false, reason: "forbidden" });
  assert.deepEqual(await deleteMedia(db, owner, randomUUID()), { ok: false, reason: "unknown" });
  assert.deepEqual(await deleteMedia(db, owner, product.published.images[0].mediaId), { ok: false, reason: "site" });
  // A file of the site that is used nowhere stays as well.
  const [unused] = await db.insert(media).values({ url: "/media/unused.webp", alt: { en: "x" }, contentType: "image/webp" }).returning();
  assert.deepEqual(await deleteMedia(db, owner, unused.id), { ok: false, reason: "site" });

  const draft = await saveProductDraft(db, helper, "DP001", product.version, { ...product.published, images: [{ mediaId: item.id, role: "gallery", alt: item.alt }] });
  assert.ok(draft.ok);
  assert.deepEqual(await deleteMedia(db, owner, item.id), { ok: false, reason: "used" }, "a saved draft is a use");
  assert.ok((await publishProduct(db, owner, "DP001", draft.version)).ok);
  assert.deepEqual(await deleteMedia(db, owner, item.id), { ok: false, reason: "used" });
  await db.update(collections).set({ imageId: other.id }).where(eq(collections.slug, "memory-art"));
  assert.deepEqual(await deleteMedia(db, owner, other.id), { ok: false, reason: "used" }, "a collection would lose its picture without a word");
  assert.equal(await db.$count(storedFiles), 5);

  await db.update(collections).set({ imageId: null });
  assert.deepEqual(await deleteMedia(db, owner, other.id), { ok: true, alt: other.alt.en });
  assert.deepEqual(await keysOf(db), [640, 700].map((width) => `media/${item.id}/${width}.webp`), "the other item's files are untouched");
  assert.equal(await db.$count(storedFileChunks), 0);
  assert.deepEqual(await deleteMedia(db, owner, other.id), { ok: false, reason: "unknown" });
});

test("a picture that comes into use while it is being deleted stays", async () => {
  const { db, owner } = await studio({ withProducts: true });
  const item = await add(db, owner, "image", await picture(700, 700).jpeg().toBuffer());
  // The product gets the picture after the first look at where it is used, just before the deleting itself.
  const batch = db.batch.bind(db);
  let batches = 0;
  const interrupted = Object.assign(Object.create(db) as Database, {
    batch: async (statements: Parameters<typeof batch>[0]) => {
      batches += 1;
      if (batches === 2) await db.insert(productImages).values({ productId: "DP001", mediaId: item.id });
      return batch(statements);
    },
  });
  assert.deepEqual(await deleteMedia(interrupted, owner, item.id), { ok: false, reason: "used" });
  assert.equal(batches, 2);
  assert.ok(await getMedia(db, owner, item.id));
  assert.equal(await db.$count(storedFiles), 2);
});

test("a published product shows an uploaded picture with its copies", async () => {
  const { db, owner } = await studio({ withProducts: true });
  const item = await add(db, owner, "image", await picture(1200, 900).jpeg().toBuffer(), { visualization: false });
  assert.ok((await updateMedia(db, owner, item.id, { alt: item.alt, caption: null, focalX: 20, focalY: 80 })).ok);
  const product = await getStudioProduct(db, owner, "DP001");
  assert.ok(product);
  const draft = await saveProductDraft(db, owner, "DP001", product.version, { ...product.published, images: [{ mediaId: item.id, role: "gallery", alt: item.alt }, ...product.published.images] });
  assert.ok(draft.ok && (await publishProduct(db, owner, "DP001", draft.version)).ok);

  const shown = (await loadCatalogue(db)).find((entry) => entry.id === "DP001")?.images[0];
  assert.deepEqual(shown, { src: item.src, srcSet: item.srcSet, width: 1200, height: 900, alt: item.alt, role: "gallery", visualization: false, focalX: 20, focalY: 80 });
  const [row] = await db.select().from(products).where(eq(products.id, "DP001"));
  assert.equal(row.status, "published");

  // Words changed in the library later reach a draft that has not touched them.
  assert.ok((await updateMedia(db, owner, item.id, { alt: { en: "Better words" }, caption: null, focalX: 20, focalY: 80 })).ok);
  const opened = await getStudioProduct(db, owner, "DP001");
  assert.ok(opened);
  assert.ok((await saveProductDraft(db, owner, "DP001", opened.version, { ...opened.published, featured: true })).ok);
  assert.ok((await updateMedia(db, owner, item.id, { alt: { en: "The best words" }, caption: null, focalX: 20, focalY: 80 })).ok);
  const again = await getStudioProduct(db, owner, "DP001");
  assert.ok(again && (await publishProduct(db, owner, "DP001", again.version)).ok);
  assert.equal((await getMedia(db, owner, item.id))?.alt.en, "The best words", "publishing does not bring the old description back");
});

test("small files are stored and read as before", async () => {
  const { db } = await studio();
  const data = randomBytes(3000);
  await storeFile(db, { key: "orders/1/a.webp", contentType: "image/webp", data });
  assert.deepEqual(await readFile(db, "orders/1/a.webp"), { key: "orders/1/a.webp", contentType: "image/webp", data });
  assert.deepEqual(await fileInfo(db, "orders/1/a.webp"), { contentType: "image/webp", bytes: 3000, chunks: 0 });
  assert.ok((await readFileRange(db, "orders/1/a.webp", 2990, 9999))?.equals(data.subarray(2990)));
  assert.equal(await readFile(db, "orders/1/b.webp"), undefined);
  assert.equal(await storedBytes(db), 3000);
  assert.equal(mediaSrc({ id: "1", url: "/media/a.webp", storageKey: null, variants: [] }), "/media/a.webp");
  assert.equal(mediaSrcSet({ id: "1", url: "/media/a.webp", storageKey: null, variants: [] }), undefined);
});

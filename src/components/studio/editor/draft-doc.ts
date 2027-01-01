/*
 * What the shared editor knows of any record, whatever it is: a product, an
 * article, a page, a question, a section of the home page. Plain functions and
 * types, no components; `use-draft-editor.ts` is the part that runs them.
 */
import type { z } from "zod";
import type { ContentStatus } from "@/db/schema";
import type { DraftEnvelope, RevisionRow } from "@/features/editing/types";
import { dateTime } from "../format";

/* -------------------------------------------------------------------------- */
/* What the page hands to the editor: plain data, dates already written out.   */
/* -------------------------------------------------------------------------- */

export type EditorServer<Doc> = {
  status: ContentStatus;
  /** Counts every save. It goes back with each action, so two people cannot overwrite each other unnoticed. */
  version: number;
  /** True once the record has been public, so visitors may know it. */
  everPublished: boolean;
  /** What visitors see while the status is published. */
  published: Doc;
  /** Edits saved but not published. `savedOn` is the date and time, written out on the server. */
  draft?: { doc: Doc; savedBy: string; savedOn: string };
  /** True when a draft is saved that Studio cannot read any more. The editor says so and offers to discard it. */
  unreadableDraft?: true;
};

/** One line of the edit history. `by` is empty for the version that was there before Studio kept a history. */
export type EditorRevision = { id: string; when: string; by: string; changed: string[] };

type StoredRecord<Doc> = { status: ContentStatus; version: number; publishedAt: Date | null; published: Doc; draft?: DraftEnvelope<Doc>; unreadableDraft?: true };

/**
 * What the editor takes, from a record as the data functions give it. For the
 * page on the server to call. Visitors have had the sections of the home page
 * from the start, so for those add `everPublished: true`.
 */
export const editorServer = <Doc>({ status, version, publishedAt, published, draft, unreadableDraft }: StoredRecord<Doc>): EditorServer<Doc> => ({
  status,
  version,
  everPublished: publishedAt !== null,
  published,
  ...(draft ? { draft: { doc: draft.doc, savedBy: draft.savedBy.name, savedOn: dateTime(new Date(draft.savedAt)) } } : {}),
  ...(unreadableDraft ? { unreadableDraft } : {}),
});

/** The history in the same way. */
export const editorRevisions = (rows: RevisionRow[]): EditorRevision[] => rows.map(({ id, createdAt, staffName, changed }) => ({ id, when: dateTime(createdAt), by: staffName, changed }));

/* -------------------------------------------------------------------------- */
/* Checks the screen runs itself. The server runs them again and is the judge. */
/* -------------------------------------------------------------------------- */

/** A document as the server would keep it as a draft (trimmed, with only what is used), or why it would refuse it. */
export type Checked<Doc> = { ok: true; doc: Doc } | { ok: false; problems: string[] };

/** Checks a working copy with the schema the server saves drafts by. */
export function checkWith<Doc>(schema: z.ZodType<Doc>, work: unknown): Checked<Doc> {
  const parsed = schema.safeParse(work, { error: () => "Something on this page cannot be saved as it is. Reload the page and try again." });
  if (parsed.success) return { ok: true, doc: parsed.data };
  return { ok: false, problems: [...new Set(parsed.error.issues.map((issue) => issue.message))] };
}

/**
 * A document as one line of text, the same for two documents the server would
 * store alike. Comparing it with the line of the last save tells whether
 * anything is unsaved, however the text was typed (a space at the end of a
 * name is not a change). `checked` is what the check said of the document.
 */
export const lineOf = <Doc>(checked: Checked<Doc>, work: unknown): string => (checked.ok ? JSON.stringify(checked.doc) : `unsaveable ${JSON.stringify(work)}`);

/**
 * True for a problem that only says something is not filled in yet, going by
 * how such sentences begin. Those wait in the checklist until the owner asks to
 * publish; a wrong value is pointed out at its field straight away.
 */
export const onlyMissing = (problem: string) => /^(Write|Add|Choose) /.test(problem);

/* -------------------------------------------------------------------------- */
/* The working copy, and what each answer of the server does to it.            */
/* -------------------------------------------------------------------------- */

/** The working copy and what is known of the server's copy. One value, so the parts of it always change together. */
export type WorkingCopy<Work> = {
  doc: Work;
  /** The line (see `lineOf`) of the document as the server last had it from this page. Anything else on the page is unsaved. */
  savedLine: string;
  /** The server's count of saves, as far as this page knows it. It goes back with every action. */
  version: number;
  /** Counts the times the whole document was replaced, when every part starts afresh. */
  turn: number;
};

/** How a kind of record is made ready for editing and checked. */
export type DocRules<Doc, Work extends Doc> = {
  open: (doc: Doc, turn: number) => Work;
  check: (work: Work) => Checked<Doc>;
  keep?: (doc: Doc, work: Work, turn: number) => Work;
};

/** A document of the server, opened for editing. */
export function openCopy<Doc, Work extends Doc>(doc: Doc, version: number, turn: number, { open, check }: DocRules<Doc, Work>): WorkingCopy<Work> {
  const work = open(doc, turn);
  return { doc: work, savedLine: lineOf(check(work), work), version, turn };
}

/** The page as the server gave it: the draft when there is one, else what is published. */
export const openRecord = <Doc, Work extends Doc>(server: EditorServer<Doc>, turn: number, rules: DocRules<Doc, Work>): WorkingCopy<Work> =>
  openCopy(server.draft?.doc ?? server.published, server.version, turn, rules);

/**
 * The working copy after publishing. `doc` is what is public now: the server
 * may have changed something, such as giving a new variant its lasting id. The
 * parts of the page carry on as they are, so `turn` stays the same.
 */
export function afterPublishing<Doc, Work extends Doc>(before: WorkingCopy<Work>, doc: Doc | undefined, version: number, rules: DocRules<Doc, Work>): WorkingCopy<Work> {
  const next = doc === undefined ? before.doc : rules.keep ? rules.keep(doc, before.doc, before.turn) : samePage(doc, before, rules);
  return { doc: next, savedLine: lineOf(rules.check(next), next), version, turn: before.turn };
}

/** What is on the page, while the server's document says the same; else the server's. */
function samePage<Doc, Work extends Doc>(doc: Doc, before: WorkingCopy<Work>, { open, check }: DocRules<Doc, Work>): Work {
  const theirs = open(doc, before.turn);
  return lineOf(check(theirs), theirs) === lineOf(check(before.doc), before.doc) ? before.doc : theirs;
}

/**
 * What to do with new data from the server:
 * - "theirs": the person asked to open someone else's version, and this is it;
 * - "latest": someone saved while this page had nothing unsaved;
 * - "keep": nothing new, or there is unsaved work here. The page then keeps its
 *   own copy and its own count, so the next save meets the two-editors check.
 */
export function newsOf({ version, known, dirty, adoptFrom }: { version: number; known: number; dirty: boolean; adoptFrom: number | null }): "theirs" | "latest" | "keep" {
  if (adoptFrom !== null && version >= adoptFrom) return "theirs";
  return !dirty && version > known ? "latest" : "keep";
}

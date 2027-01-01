"use client";

/*
 * The machinery of every Studio editor: one document in the browser, changed by
 * the parts of the page and sent to the server only when a button is pressed.
 * `useDraftEditor` runs it, `<EditorFrame>` (editor-frame.tsx) draws what stands
 * around the fields: the trail, the heading, the bar of actions, what needs
 * attention, "On this page", the history and the question before leaving.
 *
 *   type NoteEditorProps = { note: EditorServer<NoteDoc> & { id: string }; revisions: EditorRevision[]; idleMinutes: number; owner: boolean };
 *   const parts = [{ key: "text", title: "Text" }] as const;
 *   const checkNote = (work: NoteDoc) => checkWith(noteSchema, work);
 *
 *   export function NoteEditor({ note, revisions, idleMinutes, owner }: NoteEditorProps) {
 *     const editor = useDraftEditor<NoteDoc, NoteDoc, "text">({
 *       what: "note", server: note, owner, idleMinutes, parts, partOf: () => "text",
 *       open: (doc) => doc, check: checkNote, problems: noteProblems,
 *       actions: {
 *         save: (input) => saveNoteAction({ id: note.id, ...input }), publish: (input) => publishNoteAction({ id: note.id, ...input }),
 *         discard: (input) => discardNoteAction({ id: note.id, ...input }), restore: (input) => restoreNoteAction({ id: note.id, ...input }),
 *       },
 *     });
 *     const { work, set, shown, ids } = editor;
 *     return (
 *       <EditorFrame editor={editor} trail={[{ label: "Notes", href: "/studio/notes" }]} title={work.title.en || "Note without a title"} href={`/studio/notes/${note.id}`} revisions={revisions} revisionLimit={20}>
 *         <Section id={ids.text} title="Text">
 *           <TextField label="Title" value={work.title.en} error={shown.find((problem) => /title/.test(problem))} onChange={(en) => set({ title: { ...work.title, en } })} max={120} required />
 *         </Section>
 *       </EditorFrame>
 *     );
 *   }
 *
 * The page on the server makes the data with `editorServer` and `editorRevisions`
 * (draft-doc.ts). It gives the editor a `key` of the person and the record, so
 * that what one person typed is never shown to another on the same computer.
 *
 * The editor is for records that exist. "New article" is a small form on a page
 * of its own: it makes a draft and then opens the editor.
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { counted } from "@/components/studio/format";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import type { EditorAnswer } from "@/features/editing/types";
import type { ActionState } from "@/features/staff/actions";
import { loginEnded } from "@/lib/auth/constants";
import { afterPublishing, lineOf, newsOf, onlyMissing, openCopy, openRecord, type Checked, type EditorServer } from "./draft-doc";

/** What the editor is waiting for, so the right button shows that it is working. */
export type Doing = "save" | "publish" | "status" | "discard" | "restore" | "open" | "delete";

/** The answer to the last action. `id` changes with every message, so the same words are announced again. */
export type Message = { id: number; tone: "success" | "info" | "error"; text: string };

/** Someone else's save that got in first: who, when (ISO time), the version the server holds now, and which action met it. */
export type Conflict = { by: string; at: string; version: number; during: "save" | "publish" | "discard" | "restore" };

/** One part of the page, as "On this page" lists it. */
export type EditorPart<Key extends string> = { key: Key; title: string };

/** What the editor asks the server to do. Each goes to one server action, with the record's own id added by the caller. */
export type EditorActions<Doc> = {
  save: (input: { version: number; doc: Doc }) => Promise<EditorAnswer<Doc>>;
  publish: (input: { version: number }) => Promise<EditorAnswer<Doc>>;
  discard: (input: { version: number }) => Promise<EditorAnswer<Doc>>;
  restore: (input: { version: number; revisionId: string }) => Promise<EditorAnswer<Doc>>;
  /** Hides the record or shows it again. Left out for what is always shown. The server counts it as one save. */
  setStatus?: (status: "published" | "hidden") => Promise<ActionState>;
  /** Deletes the record for good, and the server opens the list it was in. Left out for what is only ever hidden. */
  remove?: () => Promise<EditorAnswer<Doc>>;
};

/** `Work` is the document as the page holds it, such as with a lasting name on every row of a list. Mostly it is the document itself. */
export type DraftEditorOptions<Doc, Work extends Doc, Key extends string> = {
  /** What is edited, in a word, as in "This article cannot be published yet". */
  what: string;
  /** The record as the page read it, handed on as it came. Another object means another answer of the server, so never put one together while drawing. */
  server: EditorServer<Doc>;
  /** Only the owner publishes, hides and deletes. */
  owner: boolean;
  /** After how many minutes without a request Studio logs a person out. */
  idleMinutes: number;
  /** The parts of the page, in order. The history is added to them. */
  parts: readonly EditorPart<Key>[];
  /** The part a problem is about, going by its wording. A problem without one simply gets no link. */
  partOf: (problem: string) => Key | undefined;
  /** Makes a document of the server ready for editing. `turn` counts the times the whole document was replaced. */
  open: (doc: Doc, turn: number) => Work;
  /** The check the server makes before it saves a draft: mostly `checkWith(schema, work)`. It runs after every change, so make it once, outside the component. The same goes for `problems`. */
  check: (work: Work) => Checked<Doc>;
  /** What still stops publishing, as sentences. */
  problems: (doc: Doc) => string[];
  /** True for a problem that is not pointed out at its field before the owner asks to publish. See `onlyMissing`. */
  waits?: (problem: string) => boolean;
  /** The document that came back from publishing, joined to what is on the page. Only for a `Work` with names of its own. */
  keep?: (doc: Doc, work: Work, turn: number) => Work;
  /** Why visitors do not see the record although it is published, when that is so: "its category Tables is hidden". */
  offWebsite?: (doc: Doc) => string | undefined;
  actions: EditorActions<Doc>;
};

/** What the frame draws, and the buttons it offers. */
export type EditorState<Key extends string> = {
  what: string;
  owner: boolean;
  idleMinutes: number;
  status: EditorServer<unknown>["status"];
  everPublished: boolean;
  draft?: { savedBy: string; savedOn: string };
  /** True when a draft is saved that Studio cannot read any more, so the page shows the record without it. */
  unreadableDraft: boolean;
  /** Why visitors do not see the record although it is published. */
  offWebsite?: string;
  parts: readonly EditorPart<Key>[];
  partOf: (problem: string) => Key | undefined;
  /** The id of each part's heading, for `<Section>`. */
  ids: Record<Key | "history", string>;

  /** True while the page holds changes that are not saved. */
  dirty: boolean;
  /** True while the page waits for the server. */
  busy: boolean;
  doing: Doing | null;
  /** True while the document is about to be replaced by the server's, when the parts of the page cannot be changed. */
  locked: boolean;
  /** Changes when the whole document was replaced: every part of the page then starts afresh. */
  turn: number;
  message: Message | null;
  conflict: Conflict | null;
  /** What the server, or the check before sending, would not take. */
  refusal: { title: string; problems: string[] } | null;
  /** Everything that stops publishing, as the page stands. */
  missing: string[];
  /** The problems to point out at their fields: a wrong value at once, a missing one after Publish was pressed, and what the server said. */
  shown: string[];
  /** True once the owner has pressed Publish with something missing. */
  asked: boolean;
  /** Set when the login is over ("ended"), or may soon be (1) or already be (2) because the server has not been asked anything for so long. */
  session: "ended" | 1 | 2 | null;

  /** Where keyboard focus should go once the screen has caught up. `id` changes with every asking. */
  focusAsk: { id: number; target: "heading" | "attention" } | null;

  save: () => void;
  saveMine: () => void;
  openTheirs: () => void;
  publish: () => void;
  discard: () => void;
  restore: (revision: { id: string }) => void;
  /** Left out when the record cannot be hidden. */
  setStatus?: (status: "published" | "hidden") => void;
  /** Left out when the record cannot be deleted, or not by this person. */
  remove?: () => void;
  /** Says that the preview shows saved work only. */
  previewRefused: () => void;
};

export type DraftEditor<Work, Key extends string> = EditorState<Key> & {
  /** The document as it stands on the page. */
  work: Work;
  /**
   * Changes some of its values. Always the same function. Give it a function
   * when the change may come from an older drawing of the page, as from a
   * writing area: `set((now) => ({ body: { ...now.body, hi: text } }))`.
   */
  set: (patch: Partial<Work> | ((now: Work) => Partial<Work>)) => void;
};

/**
 * The same list for as long as its lines stay the same. The editor works out
 * what is missing at every letter typed, and nearly always finds what it found
 * before: a part that is handed this list is then not drawn again for nothing.
 */
function useSameList(list: string[]): string[] {
  const [kept, setKept] = useState(list);
  if (kept === list || (kept.length === list.length && kept.every((line, index) => line === list[index]))) return kept;
  setKept(list);
  return list;
}

/**
 * One document in the browser, changed by the parts of the page and sent to
 * the server only when a button of the bar is pressed. Nothing is saved by
 * itself.
 *
 * The page's data comes afresh from the server after every action that goes
 * through. Status, who saved the draft and the history are read from it; the
 * document being edited is kept here, and is replaced by the server's only
 * when nothing here is unsaved or when the person asks to open someone else's
 * version.
 */
export function useDraftEditor<Doc, Work extends Doc, Key extends string>(options: DraftEditorOptions<Doc, Work, Key>): DraftEditor<Work, Key> {
  const { what, server, owner, idleMinutes, parts, partOf, check, problems, waits = onlyMissing, actions } = options;
  const router = useRouter();
  const uid = useId();
  /** Made here, so two editors kept alive by the browser never share one. */
  const ids = useMemo(() => Object.fromEntries([...parts.map((part) => part.key), "history"].map((key) => [key, `${uid}-${key}`])) as Record<Key | "history", string>, [parts, uid]);

  const [copy, setCopy] = useState(() => openRecord(server, 0, options));
  /** The data the editor last compared itself with. */
  const [seen, setSeen] = useState(server);
  const [message, setMessage] = useState<Message | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  /** What the server, or the check before sending, would not take. Shown until the next change. */
  const [refusal, setRefusal] = useState<EditorState<Key>["refusal"]>(null);
  /** True once the owner has pressed Publish with something missing: what is missing is then pointed out at its field. */
  const [asked, setAsked] = useState(false);
  /** Set while "Open their version" waits for the server: the version to take, whatever is unsaved here. */
  const [adoptFrom, setAdoptFrom] = useState<number | null>(null);
  const [doing, setDoing] = useState<Doing | null>(null);
  const [busy, startTransition] = useTransition();
  const [focusAsk, setFocusAsk] = useState<EditorState<Key>["focusAsk"]>(null);
  /** Counts the times this page has heard from the server. */
  const [contact, setContact] = useState(0);
  /** Set when the page has held unsaved changes for long without hearing from the server: 1 when logging out is near, 2 when it has probably happened. */
  const [silence, setSilence] = useState<{ contact: number; stage: 1 | 2 } | null>(null);
  /** True once the server has answered that the login is over. The page stays as it is, and the next action asks again. */
  const [loggedOut, setLoggedOut] = useState(false);

  /** When the page last heard from the server, by the browser's clock, and for which count that was noted. */
  const contactAt = useRef(0);
  const stamped = useRef(-1);

  /** The document as the server would keep it, when it would. */
  const checked = useMemo(() => check(copy.doc), [check, copy.doc]);
  const line = useMemo(() => lineOf(checked, copy.doc), [checked, copy.doc]);
  /** Everything that stops publishing, as the page stands. */
  const missing = useSameList(useMemo(() => problems(checked.ok ? checked.doc : copy.doc), [problems, checked, copy.doc]));
  const dirty = line !== copy.savedLine;

  const say = (tone: Message["tone"], text: string) => setMessage((before) => ({ id: (before?.id ?? 0) + 1, tone, text }));
  const askFocus = (target: "heading" | "attention") => setFocusAsk((before) => ({ id: (before?.id ?? 0) + 1, target }));
  /** Notes that the server answered, so it knows this person is still here. */
  const heard = <Result,>(result: Result): Result => {
    setContact((count) => count + 1);
    return result;
  };
  /** What an earlier state of the document brought up is of no use for the next. */
  const clean = () => {
    setConflict(null);
    setRefusal(null);
    setAsked(false);
  };

  // New data from the server, looked at while nothing is on its way. React may draw the data that came with an
  // answer a moment before the answer itself is taken in (`doing` is still set then): it would look like someone else's.
  if (server !== seen && !busy && (doing === null || doing === "open")) {
    setSeen(server);
    setContact((count) => count + 1);
    const news = newsOf({ version: server.version, known: copy.version, dirty, adoptFrom });
    if (news === "theirs") {
      // "Open their version": the server's copy replaces what is here.
      setCopy(openRecord(server, copy.turn + 1, options));
      setAdoptFrom(null);
      setDoing(null);
      clean();
      say("info", "Their version is open.");
      askFocus("heading");
    } else if (news === "latest") {
      // Someone saved while this page had nothing unsaved (it may have been out of sight): show what is there now.
      setCopy(openRecord(server, copy.turn + 1, options));
      clean();
      say("info", `This ${what} was changed since you opened it. The page shows the latest version.`);
    }
  }
  // "Open their version" came back with nothing new: the server could not be reached.
  if (adoptFrom !== null && !busy && server === seen) {
    setAdoptFrom(null);
    setDoing(null);
    say("error", "Their version could not be loaded. Check your connection and try again.");
  }

  // Notes the time of each answer from the server. Not when the page is merely shown again after being out of sight.
  useEffect(() => {
    if (stamped.current === contact) return;
    stamped.current = contact;
    contactAt.current = Date.now();
  }, [contact]);

  // Studio logs a person out after a time without any request, and typing sends none. With unsaved
  // changes the page says when two thirds of that time have passed, and when the time is up.
  useEffect(() => {
    if (!dirty) return;
    const idle = idleMinutes * 60_000;
    const since = Date.now() - contactAt.current;
    const timers = [
      setTimeout(() => setSilence({ contact, stage: 1 }), Math.max(0, (idle * 2) / 3 - since)),
      // The server notes a visit at most once a minute, so its own count may have started a minute earlier.
      setTimeout(() => setSilence({ contact, stage: 2 }), Math.max(0, idle - 60_000 - since)),
    ];
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [dirty, contact, idleMinutes]);
  const silent = dirty && silence?.contact === contact ? silence.stage : null;

  /** A change made by a part of the page. What the last action said is cleared: it was about another state of the page. */
  const set = useCallback((patch: Partial<Work> | ((now: Work) => Partial<Work>)) => {
    setCopy((before) => ({ ...before, doc: { ...before.doc, ...(typeof patch === "function" ? patch(before.doc) : patch) } }));
    setMessage(null);
    setRefusal(null);
  }, []);

  /** Runs one action at a time. The page stays as typed if the server cannot be reached. */
  const run = (job: Doing, task: () => Promise<void>) => {
    if (busy) return;
    setDoing(job);
    setMessage(null);
    setLoggedOut(false);
    startTransition(async () => {
      try {
        await task();
      } catch (error) {
        // Once the record is deleted the server opens the list it was in.
        if (job === "delete" && sentElsewhere(error)) return;
        say(
          "error",
          sentElsewhere(error)
            ? "That did not go through: Studio opened another page instead, because your access has changed."
            : "That did not go through. Check your connection and try again. What you typed is still here.",
        );
      } finally {
        setDoing(null);
      }
    });
  };

  /** Says why the server refused: the login has ended, someone else's save, a list of problems, or one sentence. */
  const refused = (result: Extract<EditorAnswer<Doc>, { ok: false }>, during: Conflict["during"]) => {
    if (result.loggedOut) {
      setLoggedOut(true);
      say("error", "Your login has ended, so that was not done.");
      askFocus("attention");
    } else if (result.conflict) {
      // The same warning a second time would look as if the button had done nothing.
      if (during === "save" && conflict?.during === "save" && conflict.version !== result.conflict.version) say("error", `This ${what} was saved again just now, so yours is still not saved. Look at their version once more, then choose.`);
      setConflict({ ...result.conflict, during });
      setRefusal(null);
      askFocus("attention");
    } else if (result.problems && result.problems.length > 0) {
      setRefusal({ title: result.error, problems: result.problems });
      askFocus("attention");
      // The reason may be in the library, which others change meanwhile: the page then shows what there is to choose.
      if (during === "publish") router.refresh();
    } else {
      say("error", result.error);
    }
  };

  /** The whole document replaced by one from the server: after discarding a draft or restoring a version. */
  const replaceWith = (doc: Doc, version: number) => {
    setCopy((before) => openCopy(doc, version, before.turn + 1, options));
    clean();
    askFocus("heading");
  };

  /**
   * Sends the working copy as a draft. `over` is the version of someone
   * else's save to write over ("Save mine anyway"). `during` is the action the
   * save is a part of: publishing saves first, and when that meets someone
   * else's save it is the publishing that was refused. Answers with the new
   * version, or with null when the draft was not saved, which it has said.
   */
  const sendDraft = async ({ over, during = "save" }: { over?: number; during?: Conflict["during"] } = {}): Promise<number | null> => {
    if (!checked.ok) {
      setRefusal({ title: "This cannot be saved yet", problems: checked.problems });
      askFocus("attention");
      return null;
    }
    const result = heard(await actions.save({ version: over ?? copy.version, doc: checked.doc }));
    if (!result.ok) {
      refused(result, during);
      return null;
    }
    // What was sent is saved. Anything typed while it was on its way is still unsaved.
    setCopy((before) => ({ ...before, savedLine: line, version: result.version }));
    setConflict(null);
    setRefusal(null);
    return result.version;
  };

  const offWebsite = options.offWebsite?.(server.published);
  const savedText = {
    published: offWebsite ? `Draft saved. The ${what} is not on the website: ${offWebsite}.` : "Draft saved. Visitors still see the published version.",
    hidden: `Draft saved. The ${what} stays hidden.`,
    draft: "Draft saved. Nothing of it is public until it is published.",
  }[server.status];

  const save = () => {
    if (busy) return;
    if (!dirty) {
      say("info", conflict ? "There is nothing new of yours to save. Open their version to carry on." : "There is nothing new to save.");
      return;
    }
    run("save", async () => {
      if ((await sendDraft()) !== null) say("success", savedText);
    });
  };

  const saveMine = () => {
    const theirs = conflict?.version;
    if (theirs === undefined) return;
    run("save", async () => {
      if ((await sendDraft({ over: theirs })) === null) return;
      say("success", savedText);
      // The warning is gone, and the pressed button with it.
      askFocus("heading");
    });
  };

  const openTheirs = () => {
    if (!conflict || busy) return;
    setAdoptFrom(conflict.version);
    setDoing("open");
    setMessage(null);
    startTransition(() => {
      router.refresh();
    });
  };

  const publish = () => {
    if (busy) return;
    if (missing.length > 0) {
      setAsked(true);
      say("error", `This ${what} cannot be published yet: ${counted(missing.length, "thing is", "things are")} missing. The list is at the top of the page.`);
      askFocus("attention");
      return;
    }
    run("publish", async () => {
      // Publishing takes the saved draft, so what is unsaved is saved first.
      let version = copy.version;
      if (dirty) {
        const saved = await sendDraft({ during: "publish" });
        if (saved === null) return;
        version = saved;
      }
      const result = heard(await actions.publish({ version }));
      if (!result.ok) {
        refused(result, "publish");
        return;
      }
      setCopy((before) => afterPublishing(before, result.doc, result.version, options));
      clean();
      const unseen = options.offWebsite?.(result.doc ?? copy.doc);
      if (result.version === version) say("info", result.message);
      else say("success", unseen ? `Published, but not on the website: ${unseen}.` : result.message);
    });
  };

  const discard = () =>
    run("discard", async () => {
      const result = heard(await actions.discard({ version: copy.version }));
      if (!result.ok) {
        refused(result, "discard");
        return;
      }
      replaceWith(result.doc ?? server.published, result.version);
      say("success", result.message);
    });

  const restore = (revision: { id: string }) =>
    run("restore", async () => {
      const result = heard(await actions.restore({ version: copy.version, revisionId: revision.id }));
      if (!result.ok) {
        refused(result, "restore");
        return;
      }
      if (result.doc) replaceWith(result.doc, result.version);
      else setCopy((before) => ({ ...before, version: result.version }));
      say("success", result.message);
    });

  const { setStatus, remove } = actions;
  const changeStatus = (status: "published" | "hidden") =>
    run("status", async () => {
      if (!setStatus) return;
      const result = heard(await setStatus(status));
      // Not by asking for the page again, as below: that would open the login page over what was typed.
      if (result.error === loginEnded) return refused({ ok: false, error: result.error, loggedOut: true }, "save");
      if (result.error || !result.done) {
        say("error", result.error ?? "The status was not changed. Reload the page and try again.");
        // The status shown here may be out of date: someone else may have hidden or shown the record.
        router.refresh();
        return;
      }
      // The server counts a change of status as one save, and this page's count moves with it. If someone
      // else saved in between, the counts differ and the next save here meets the two-editors check.
      setCopy((before) => ({ ...before, version: before.version + 1 }));
      if (status === "hidden") say("success", `The ${what} is hidden from the website now.`);
      else say("success", offWebsite ? `The ${what} is published again, but not on the website: ${offWebsite}.` : `The ${what} is on the website again.`);
    });

  const removeRecord = () =>
    run("delete", async () => {
      if (!remove) return;
      const result = heard(await remove());
      if (result.ok) say("success", result.message);
      else refused(result, "save");
    });

  /** The problems pointed out at their fields: a wrong value at once, a missing one after Publish was pressed, and what the server said. */
  const shown = useSameList([...missing.filter((problem) => asked || !waits(problem)), ...(refusal?.problems ?? [])]);

  return {
    what,
    owner,
    idleMinutes,
    status: server.status,
    everPublished: server.everPublished,
    draft: server.draft,
    unreadableDraft: server.unreadableDraft ?? false,
    offWebsite,
    parts,
    partOf,
    ids,
    dirty,
    busy,
    doing,
    // A change made while the document is replaced would be lost under the answer. A plain save replaces nothing, so typing may go on through it.
    locked: doing === "publish" || doing === "discard" || doing === "restore" || doing === "open" || doing === "delete",
    turn: copy.turn,
    message,
    conflict,
    refusal,
    missing,
    shown,
    asked,
    session: loggedOut ? "ended" : silent,
    focusAsk,
    save,
    saveMine,
    openTheirs,
    publish,
    discard,
    restore,
    ...(owner && setStatus ? { setStatus: changeStatus } : {}),
    ...(owner && remove ? { remove: removeRecord } : {}),
    previewRefused: () => say("info", "Save the draft first. The preview shows saved work only."),
    work: copy.doc,
    set,
  };
}

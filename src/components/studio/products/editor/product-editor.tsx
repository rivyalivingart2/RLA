"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { counted } from "@/components/studio/format";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { publishProblems, type EditorResult, type ProductDoc } from "@/features/products/doc";
import { discardProductDraftAction, publishProductAction, restoreRevisionAction, saveProductDraftAction, setProductStatusAction } from "@/features/products/studio-actions";
import { loginEnded } from "@/lib/auth/constants";
import { ActionBar, type Doing, type Message } from "./action-bar";
import { Checklist, ConflictNotice, Refusal, SessionNotice, type Conflict } from "./attention";
import { CategorySection, DetailsSection, PriceSection } from "./details-sections";
import { checkDoc, fingerprint, hiddenBecause, keepRows, lineOf, onlyMissing, openDoc, partOf, parts, type EditorCollection, type EditorDoc, type EditorProduct, type EditorRevision, type EditorStaff, type FieldRow, type PartKey, type PictureRow, type VariantRow } from "./editor-doc";
import { OnThisPage, useSameList } from "./editor-parts";
import { HistoryList } from "./history-list";
import { PicturesEditor } from "./pictures-editor";
import { QuestionsEditor } from "./questions-editor";
import { VariantsEditor } from "./variants-editor";

type ProductEditorProps = {
  product: EditorProduct;
  /** The latest published versions, newest first. */
  revisions: EditorRevision[];
  /** How many versions the page is given at most. */
  revisionLimit: number;
  /** After how many minutes without a request Studio logs a person out. */
  idleMinutes: number;
  /** The collections and their categories, for the category list. */
  collections: EditorCollection[];
  staff: EditorStaff;
};

/** The working copy and what is known of the server's copy. One value, so the parts of it always change together. */
type Work = {
  doc: EditorDoc;
  /** The line (see `lineOf`) of the document as the server last had it from this page. Anything else on the page is unsaved. */
  savedLine: string;
  /** The server's count of saves, as far as this page knows it. It goes back with every action. */
  version: number;
  /** Counts the times the whole document was replaced, when every part starts afresh. */
  turn: number;
};

/** The page as the server gave it: the draft when there is one, else what is published. */
function begin(product: EditorProduct, turn: number): Work {
  const doc = openDoc(product.draft?.doc ?? product.published, turn);
  return { doc, savedLine: fingerprint(doc), version: product.version, turn };
}

/**
 * The product editor: one document in the browser, changed by the parts of
 * the page and sent to the server only when a button of the bar is pressed.
 * Nothing is saved by itself.
 *
 * The page's data comes afresh from the server after every action that goes
 * through. Status, who saved the draft, the pictures and the history are
 * read from it; the document being edited is kept here, and is replaced by
 * the server's only when nothing here is unsaved or when the person asks to
 * open someone else's version.
 */
export function ProductEditor({ product, revisions, revisionLimit, idleMinutes, collections, staff }: ProductEditorProps) {
  const router = useRouter();
  const owner = staff.role === "owner";
  const uid = useId();
  /** The id of each part's heading. Made here, so two editors kept alive by the browser never share one. */
  const ids = useMemo(() => Object.fromEntries(parts.map((part) => [part.key, `${uid}-${part.key}`])) as Record<PartKey, string>, [uid]);

  const [work, setWork] = useState(() => begin(product, 0));
  /** The data the editor last compared itself with. */
  const [seen, setSeen] = useState(product);
  const [message, setMessage] = useState<Message | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  /** What the server, or the check before sending, would not take. Shown until the next change. */
  const [refusal, setRefusal] = useState<{ title: string; problems: string[] } | null>(null);
  /** True once the owner has pressed Publish with something missing: what is missing is then pointed out at its field. */
  const [asked, setAsked] = useState(false);
  /** Set while "Open their version" waits for the server: the version to take, whatever is unsaved here. */
  const [adoptFrom, setAdoptFrom] = useState<number | null>(null);
  const [doing, setDoing] = useState<Doing | null>(null);
  const [busy, startTransition] = useTransition();
  /** Where keyboard focus should go once the screen has caught up. */
  const [focusAsk, setFocusAsk] = useState<{ id: number; target: "heading" | "attention" } | null>(null);
  /** Counts the times this page has heard from the server. */
  const [contact, setContact] = useState(0);
  /** Set when the page has held unsaved changes for long without hearing from the server: 1 when logging out is near, 2 when it has probably happened. */
  const [silence, setSilence] = useState<{ contact: number; stage: 1 | 2 } | null>(null);

  /** True once the server has answered that the login is over. The page stays as it is, and the next action asks again. */
  const [loggedOut, setLoggedOut] = useState(false);

  const heading = useRef<HTMLHeadingElement>(null);
  const attention = useRef<HTMLDivElement>(null);
  const focused = useRef(0);
  /** When the page last heard from the server, by the browser's clock, and for which count that was noted. */
  const contactAt = useRef(0);
  const stamped = useRef(-1);

  /** The document as the server would keep it, when it would. */
  const checked = useMemo(() => checkDoc(work.doc), [work.doc]);
  const line = useMemo(() => lineOf(checked, work.doc), [checked, work.doc]);
  const dirty = line !== work.savedLine;
  /** Everything that stops publishing, as the page stands. */
  const missing = useSameList(useMemo(() => publishProblems(checked.ok ? checked.doc : work.doc), [checked, work.doc]));

  const say = (tone: Message["tone"], text: string) => setMessage((before) => ({ id: (before?.id ?? 0) + 1, tone, text }));
  const askFocus = (target: "heading" | "attention") => setFocusAsk((before) => ({ id: (before?.id ?? 0) + 1, target }));
  /** Notes that the server answered, so it knows this person is still here. */
  const heard = <Result,>(result: Result): Result => {
    setContact((count) => count + 1);
    return result;
  };

  // New data from the server, looked at while nothing is on its way.
  if (product !== seen && !busy) {
    setSeen(product);
    setContact((count) => count + 1);
    if (adoptFrom !== null && product.version >= adoptFrom) {
      // "Open their version": the server's copy replaces what is here.
      setWork(begin(product, work.turn + 1));
      setAdoptFrom(null);
      setDoing(null);
      setConflict(null);
      setRefusal(null);
      setAsked(false);
      say("info", "Their version is open.");
      askFocus("heading");
    } else if (!dirty && product.version > work.version) {
      // Someone saved while this page had nothing unsaved (it may have been out of sight): show what is there now.
      setWork(begin(product, work.turn + 1));
      setConflict(null);
      setRefusal(null);
      setAsked(false);
      say("info", "This product was changed since you opened it. The page shows the latest version.");
    }
    // With unsaved changes the page keeps its own copy and its own version, so the next save meets the two-editors check.
  }
  // "Open their version" came back with nothing new: the server could not be reached.
  if (adoptFrom !== null && !busy && product === seen) {
    setAdoptFrom(null);
    setDoing(null);
    say("error", "Their version could not be loaded. Check your connection and try again.");
  }

  useEffect(() => {
    if (!focusAsk || focused.current === focusAsk.id) return;
    focused.current = focusAsk.id;
    (focusAsk.target === "heading" ? heading : attention).current?.focus();
  }, [focusAsk]);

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

  /**
   * A change made by a part of the page. What the last action said is cleared: it was about another state of the page.
   * These stay the same functions for as long as the editor is open, so a part is drawn again only for a change of its own.
   */
  const set = useCallback((patch: Partial<EditorDoc>) => {
    setWork((before) => ({ ...before, doc: { ...before.doc, ...patch } }));
    setMessage(null);
    setRefusal(null);
  }, []);
  const setVariants = useCallback((variants: VariantRow[]) => set({ variants }), [set]);
  const setImages = useCallback((images: PictureRow[]) => set({ images }), [set]);
  const setFields = useCallback((fields: FieldRow[]) => set({ fields }), [set]);

  /** Runs one action at a time. The page stays as typed if the server cannot be reached. */
  const run = (what: Doing, task: () => Promise<void>) => {
    if (busy) return;
    setDoing(what);
    setMessage(null);
    setLoggedOut(false);
    startTransition(async () => {
      try {
        await task();
      } catch (error) {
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
  const refused = (result: Extract<EditorResult, { ok: false }>, during: Conflict["during"]) => {
    if (result.loggedOut) {
      setLoggedOut(true);
      say("error", "Your login has ended, so that was not done.");
      askFocus("attention");
    } else if (result.conflict) {
      // The same warning a second time would look as if the button had done nothing.
      if (during === "save" && conflict?.during === "save" && conflict.version !== result.conflict.version) say("error", "This product was saved again just now, so yours is still not saved. Look at their version once more, then choose.");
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
  const replaceWith = (doc: ProductDoc, version: number) => {
    setWork((before) => {
      const next = openDoc(doc, before.turn + 1);
      return { doc: next, savedLine: fingerprint(next), version, turn: before.turn + 1 };
    });
    setConflict(null);
    setRefusal(null);
    setAsked(false);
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
    const result = heard(await saveProductDraftAction({ id: product.id, version: over ?? work.version, doc: checked.doc }));
    if (!result.ok) {
      refused(result, during);
      return null;
    }
    // What was sent is saved. Anything typed while it was on its way is still unsaved.
    setWork((before) => ({ ...before, savedLine: line, version: result.version }));
    setConflict(null);
    setRefusal(null);
    return result.version;
  };

  /** Why visitors do not see the product although it may be published: its category or its collection is hidden. */
  const offWebsite = hiddenBecause(product.published.categoryId, collections);
  const savedText = {
    published: offWebsite ? `Draft saved. The product is not on the website: ${offWebsite}.` : "Draft saved. Visitors still see the published version.",
    hidden: "Draft saved. The product stays hidden.",
    draft: "Draft saved. Nothing of it is public until it is published.",
  }[product.status];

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
      say("error", `This product cannot be published yet: ${counted(missing.length, "thing is", "things are")} missing. The list is at the top of the page.`);
      askFocus("attention");
      return;
    }
    run("publish", async () => {
      // Publishing takes the saved draft, so what is unsaved is saved first.
      let version = work.version;
      if (dirty) {
        const saved = await sendDraft({ during: "publish" });
        if (saved === null) return;
        version = saved;
      }
      const result = heard(await publishProductAction({ id: product.id, version }));
      if (!result.ok) {
        refused(result, "publish");
        return;
      }
      // What is public now comes back with it: new variants have their lasting ids there.
      const { doc } = result;
      setWork((before) => {
        const next = doc ? keepRows(doc, before.doc, before.turn) : before.doc;
        return { doc: next, savedLine: fingerprint(next), version: result.version, turn: before.turn };
      });
      setConflict(null);
      setRefusal(null);
      setAsked(false);
      const unseen = hiddenBecause(doc?.categoryId ?? work.doc.categoryId, collections);
      if (result.version === version) say("info", result.message);
      else say("success", unseen ? `Published, but not on the website: ${unseen}.` : result.message);
    });
  };

  const discard = () =>
    run("discard", async () => {
      const result = heard(await discardProductDraftAction({ id: product.id, version: work.version }));
      if (!result.ok) {
        refused(result, "discard");
        return;
      }
      replaceWith(result.doc ?? product.published, result.version);
      say("success", result.message);
    });

  const restore = (revision: EditorRevision) =>
    run("restore", async () => {
      const result = heard(await restoreRevisionAction({ id: product.id, version: work.version, revisionId: revision.id }));
      if (!result.ok) {
        refused(result, "restore");
        return;
      }
      if (result.doc) replaceWith(result.doc, result.version);
      else setWork((before) => ({ ...before, version: result.version }));
      say("success", result.message);
    });

  const changeStatus = (status: "published" | "hidden") =>
    run("status", async () => {
      const form = new FormData();
      form.set("status", status);
      form.append("ids", product.id);
      const result = heard(await setProductStatusAction(form));
      // Not by asking for the page again, as below: that would open the login page over what was typed.
      if (result.error === loginEnded) return refused({ ok: false, error: result.error, loggedOut: true }, "save");
      if (result.error || !result.done) {
        say("error", result.error ?? "The status was not changed. Reload the page and try again.");
        // The status shown here may be out of date: someone else may have hidden or shown the product.
        router.refresh();
        return;
      }
      // The server counts a change of status as one save, and this page's count moves with it. If someone
      // else saved in between, the counts differ and the next save here meets the two-editors check.
      setWork((before) => ({ ...before, version: before.version + 1 }));
      if (status === "hidden") say("success", "The product is hidden from the website now.");
      else say("success", offWebsite ? `The product is published again, but not on the website: ${offWebsite}.` : "The product is on the website again.");
    });

  const title = work.doc.name.en.trim() || "Product without a name";
  const here = `/studio/products/${encodeURIComponent(product.id)}`;
  /** The problems pointed out at their fields: a wrong value at once, a missing one after Publish was pressed, and what the server said. */
  const shown = useSameList([...missing.filter((problem) => asked || !onlyMissing(problem)), ...(refusal?.problems ?? [])]);
  const todo: Partial<Record<PartKey, number>> = {};
  for (const problem of missing) {
    const part = partOf(problem);
    if (part) todo[part] = (todo[part] ?? 0) + 1;
  }
  /** While the document is about to be replaced by the server's, the parts cannot be changed: a change would be lost under the answer. A plain save replaces nothing, so typing may go on through it. */
  const locked = doing === "publish" || doing === "discard" || doing === "restore" || doing === "open";

  return (
    <div>
      <Breadcrumbs items={[{ label: "Products", href: "/studio/products" }, { label: title }]} />
      <header className="mb-4">
        <h1 ref={heading} tabIndex={-1} className="type-h3 wrap-anywhere">
          {title}
        </h1>
        <p className="flex flex-wrap items-center gap-x-4 text-(length:--text-small) text-muted">
          <span>Reference {product.id}</span>
          {product.status === "published" && offWebsite ? <span className="text-warning">Not on the website: {offWebsite}.</span> : null}
          {product.status === "published" && !offWebsite ? (
            <a href={`/en/shop/${product.published.slug}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center text-accent-strong underline underline-offset-4">
              See it on the website
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
        </p>
      </header>

      <div className="xl:flex xl:items-start xl:gap-10">
        <OnThisPage ids={ids} missing={todo} className="mb-2 xl:sticky xl:top-6 xl:order-last xl:mb-0 xl:w-52 xl:shrink-0" />

        <div className="flex min-w-0 flex-1 flex-col md:max-w-(--container-text)">
          <ActionBar
            name={product.published.name.en.trim() || title}
            status={product.status}
            draft={product.draft}
            everPublished={product.everPublished}
            owner={owner}
            dirty={dirty}
            busy={busy}
            doing={doing}
            message={message}
            previewHref={`${here}/preview`}
            onSave={save}
            onPublish={publish}
            onPreviewRefused={() => say("info", "Save the draft first. The preview shows saved work only.")}
            onStatus={changeStatus}
            onDiscard={discard}
          />

          <div ref={attention} tabIndex={-1} role="group" aria-label="What needs attention" className="mt-4 flex scroll-mt-4 flex-col gap-3">
            {loggedOut ? <SessionNotice stage="ended" idleMinutes={idleMinutes} /> : silent ? <SessionNotice stage={silent} idleMinutes={idleMinutes} /> : null}
            {conflict ? <ConflictNotice conflict={conflict} dirty={dirty} busy={busy} href={here} onOpenTheirs={openTheirs} onSaveMine={saveMine} /> : null}
            {refusal ? <Refusal title={refusal.title} problems={refusal.problems} ids={ids} /> : null}
            <Checklist missing={missing} ids={ids} owner={owner} asked={asked} refused={refusal !== null} />
          </div>

          {/* A new `turn` is a new document from the server: every part starts afresh with it. */}
          <div key={work.turn} inert={locked} className="mt-4">
            <DetailsSection id={ids.details} doc={work.doc} set={set} shown={shown} />
            <CategorySection id={ids.category} doc={work.doc} set={set} shown={shown} collections={collections} publicSlug={product.everPublished ? product.published.slug : undefined} />
            <PriceSection id={ids.price} doc={work.doc} set={set} shown={shown} />
            <VariantsEditor id={ids.variants} variants={work.doc.variants} onChange={setVariants} shown={shown} />
            <PicturesEditor id={ids.pictures} images={work.doc.images} onChange={setImages} shown={shown} pictures={product.pictures} staffId={staff.id} />
            <QuestionsEditor id={ids.questions} fields={work.doc.fields} onChange={setFields} shown={shown} missing={missing} asked={asked} />
          </div>
          <HistoryList id={ids.history} revisions={revisions} limit={revisionLimit} status={product.status} offWebsite={offWebsite} replaces={dirty || Boolean(product.draft)} busy={busy} onRestore={restore} />
        </div>
      </div>

      <LeaveGuard active={dirty && adoptFrom === null} />
    </div>
  );
}

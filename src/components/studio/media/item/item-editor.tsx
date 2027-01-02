"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { LoginLink } from "@/components/studio/login-link";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { StickyBar } from "@/components/studio/sticky-bar";
import { TwoEditorsNotice } from "@/components/studio/two-editors-notice";
import { Button } from "@/components/ui/button";
import { Radio } from "@/components/ui/choice";
import { Notice, StatusLabel } from "@/components/ui/notice";
import { ownerChangesIt, uploadLimits } from "@/features/media/rules";
import { saveMediaAction } from "@/features/media/studio-actions";
import { mayBeReal, nounOf, shows } from "../words";
import { FocusPoint } from "./focus-point";
import { checkForm, detailsOf, formOf, sameForm, type EditedItem, type ItemForm, type ItemProblems } from "./item-doc";
import { PictureView, TextsView } from "./item-view";
import { VideoPlayer } from "./video-player";

type Message = { tone: "success" | "info" | "error"; text: string; loggedOut?: boolean };

type ItemEditorProps = {
  item: EditedItem;
  /** Only the owner says whether the item is a design visualization. */
  owner: boolean;
  /** False for staff once visitors see the item: only the owner changes what is on the website. */
  canEdit: boolean;
  /** What stands under the form: the facts, where the item is used, and deleting it. */
  children: ReactNode;
};

/**
 * One picture or video of the library: looking at it, choosing the point that
 * stays in view, and its texts. One Save for all of it. Nothing is saved by
 * itself, and what was typed stays until it is saved, whatever the server says.
 *
 * With something unsaved the page keeps the values it was opened with, also
 * when it comes afresh from the server. They go along with a save, and so the
 * server notices when someone else has changed the item in the meantime.
 */
export function ItemEditor({ item, owner, canEdit, children }: ItemEditorProps) {
  const router = useRouter();
  const [form, setForm] = useState(() => formOf(item));
  /** The form as the server has it. Anything else on the page is unsaved. */
  const [saved, setSaved] = useState(form);
  /** The data the form was last filled from. */
  const [seen, setSeen] = useState(item);
  const [problems, setProblems] = useState<ItemProblems>({});
  const [message, setMessage] = useState<Message | null>(null);
  /** Someone else's save that got in first. */
  const [conflict, setConflict] = useState<{ by: string; at: string } | null>(null);
  /** True while "Open their version" waits for the server. */
  const [opening, setOpening] = useState(false);
  const [busy, startTransition] = useTransition();
  /** Where keyboard focus should go once the screen has caught up. */
  const [focusAsk, setFocusAsk] = useState<{ id: number; target: "heading" | "conflict" } | null>(null);
  const element = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const attention = useRef<HTMLDivElement>(null);
  const focused = useRef(0);
  const note = useId();
  const kindName = useId();
  const textsName = useId();
  const saving = busy && !opening;
  const unsaved = !sameForm(form, saved);
  const askFocus = (target: "heading" | "conflict") => setFocusAsk((before) => ({ id: (before?.id ?? 0) + 1, target }));

  // What the last save said is old news when the person comes back to the page.
  useLayoutEffect(() => () => setMessage(null), []);

  // New data from the server, taken over while nothing is on its way, and only when nothing of the person's would be lost.
  if (item !== seen && !busy && (opening || !unsaved)) {
    const now = formOf(item);
    setSeen(item);
    setForm(now);
    setSaved(now);
    setConflict(null);
    setProblems({});
    if (opening) {
      setOpening(false);
      setMessage({ tone: "info", text: "Their version is open." });
      askFocus("heading");
    }
  }
  // "Open their version" came back with nothing new: the server could not be reached.
  if (opening && !busy && item === seen) {
    setOpening(false);
    setMessage({ tone: "error", text: "Their version could not be loaded. Check your connection and try again." });
  }

  useEffect(() => {
    if (!focusAsk || focused.current === focusAsk.id) return;
    focused.current = focusAsk.id;
    (focusAsk.target === "heading" ? heading : attention).current?.focus();
  }, [focusAsk]);

  const noun = nounOf(item.kind);

  const change = (patch: Partial<ItemForm>) => {
    setForm((before) => ({ ...before, ...patch }));
    setMessage(null);
    // A mistake is pointed out until its field is changed.
    setProblems((before) => ({ alt: patch.alt ? undefined : before.alt, caption: patch.caption ? undefined : before.caption }));
  };

  /** Sends the form. With `overwrite` it takes the place of whatever the item says by now. */
  const send = (overwrite: boolean) => {
    if (busy) return;
    setMessage(null);
    const details = detailsOf(item.id, form, saved);
    const checked = checkForm(details, form);
    setProblems(checked.ok ? {} : checked.problems);
    if (!checked.ok) {
      if (checked.problems.other) setMessage({ tone: "error", text: checked.problems.other });
      // Once the fields are marked, to the first of them.
      requestAnimationFrame(() => element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    if (!unsaved) return setMessage({ tone: "info", text: conflict ? "There is nothing new of yours to save. Open their version to carry on." : "There is nothing new to save." });
    startTransition(async () => {
      try {
        const result = await saveMediaAction(overwrite ? { ...details, overwrite } : details);
        if (!result.ok && result.conflict) {
          // The same warning a second time would look as if the button had done nothing.
          if (conflict) setMessage({ tone: "error", text: "Yours is still not saved. Choose above which version to keep." });
          setConflict(result.conflict);
          return askFocus("conflict");
        }
        if (!result.ok) return setMessage({ tone: "error", text: result.error, loggedOut: result.loggedOut });
        // What was sent is saved. Anything typed while it was on its way is still unsaved.
        setSaved(checked.kept);
        setConflict(null);
        setMessage({ tone: "success", text: result.message });
        // The warning is gone, and the pressed button with it.
        if (overwrite) askFocus("heading");
      } catch (error) {
        setMessage({
          tone: "error",
          text: sentElsewhere(error)
            ? "That was not saved: Studio opened another page instead, because your access has changed."
            : "That was not saved. Check your connection and try again. What you typed is still here.",
        });
      }
    });
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send(false);
  };
  const openTheirs = () => {
    if (busy) return;
    setMessage(null);
    setOpening(true);
    startTransition(() => router.refresh());
  };

  const picture = item.src ? { src: item.src, srcSet: item.srcSet, width: item.width, height: item.height } : undefined;
  const pictureAlt = item.kind === "video" ? "The still of this video" : item.alt.en;
  const player = item.videoSrc ? <VideoPlayer src={item.videoSrc} label={item.alt.en} poster={item.src} width={item.width} height={item.height} /> : null;
  const noPicture = !picture && item.kind === "image" ? <p className="text-warning">This picture cannot be shown: its file is missing.</p> : null;

  // What was typed before the item came on the website stays to be copied: the form is then left open.
  if (!canEdit && !unsaved) {
    return (
      <div className={layout}>
        <div className={mainColumn}>
          {player}
          {picture ? <PictureView picture={picture} alt={pictureAlt} point={form.point} /> : noPicture}
        </div>
        <TextsView item={item} heading={textsName} />
        <div className={sideColumn}>{children}</div>
      </div>
    );
  }

  return (
    <form ref={element} onSubmit={save} noValidate className={layout}>
      {/* While their version is on its way the fields cannot be changed: a change would be lost under it. */}
      <div inert={opening} className={mainColumn}>
        {player}
        {picture ? (
          <FocusPoint
            picture={picture}
            alt={pictureAlt}
            hint={`${item.kind === "video" ? "This is the still that stands for the video until it plays. " : ""}Press the most important spot. When the picture is cut to fit, this spot stays visible.`}
            point={form.point}
            onChange={(point) => change({ point })}
          />
        ) : (
          noPicture
        )}
      </div>

      <div className="flex min-w-0 max-w-(--container-text) flex-col gap-5 max-xl:mt-4 xl:col-start-2">
        <div inert={opening} className="flex flex-col gap-5">
          <h2 ref={heading} tabIndex={-1} className="type-studio-heading">
            Description and caption
          </h2>
          <TextField
            label="Description"
            hint="Say what can be seen, for people who cannot see it: the piece, its colours, where it stands."
            error={problems.alt}
            value={form.alt.en}
            onChange={(en) => change({ alt: { ...form.alt, en } })}
            max={uploadLimits.altMax}
            rows={4}
            required
          />
          <TextField
            label="Caption"
            hint={item.kind === "video" ? "Shown under the film on the page of a creation." : "Shown under the picture on the page of a creation and as the cover of an article, and in the text of an article or a page where no other caption is written for it."}
            error={problems.caption}
            value={form.caption.en}
            onChange={(en) => change({ caption: { ...form.caption, en } })}
            max={uploadLimits.caption}
            rows={2}
            optional
          />
          <Translations
            items={[
              { label: "Description", text: form.alt, onChange: (alt) => change({ alt }), max: uploadLimits.altMax, rows: 3 },
              { label: "Caption", text: form.caption, onChange: (caption) => change({ caption }), max: uploadLimits.caption, rows: 2 },
            ]}
          />
          {owner ? (
            <fieldset>
              <legend className="text-(length:--text-small) font-semibold">What does it show?</legend>
              {[true, false].map((visualization) => (
                <Radio key={String(visualization)} name={kindName} checked={form.visualization === visualization} onChange={() => change({ visualization })} className="items-start">
                  {shows(item.kind, visualization)}
                  {visualization ? null : <span className="type-caption block">{mayBeReal(item.kind)}</span>}
                </Radio>
              ))}
            </fieldset>
          ) : null}
        </div>
        {canEdit ? null : <Notice tone="warning" title={ownerChangesIt}>What you have changed is not saved. It is still here, so that you can copy it.</Notice>}
        {conflict ? (
          <div ref={attention} tabIndex={-1} role="group" aria-label="What needs attention">
            <TwoEditorsNotice what={noun} by={conflict.by} at={conflict.at} dirty={unsaved} busy={busy} href={`/studio/media/${item.id}`} onOpenTheirs={openTheirs} onSaveMine={() => send(true)} />
          </div>
        ) : null}
      </div>

      <StickyBar
        role="region"
        aria-label="Save"
        className="sticky bottom-0 z-(--z-header) -mx-4 border-t border-line bg-background/95 px-4 py-3 backdrop-blur-sm sm:-mx-8 sm:px-8 md:static md:z-auto md:mx-0 md:border-t-0 md:bg-transparent md:p-0 md:backdrop-blur-none xl:col-start-2"
      >
        {/* Both lines are always here, so a screen reader hears them change. */}
        <p role="status" className={message?.tone === "success" ? "text-success" : undefined}>
          {message && message.tone !== "error" ? <span className="mb-2 block">{message.text}</span> : null}
        </p>
        <p role="alert" className="text-error">
          {message?.tone === "error" ? (
            <span className="mb-2 block">
              {message.text}
              {message.loggedOut ? <LoginLink /> : null}
            </span>
          ) : null}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" aria-disabled={busy || undefined} aria-busy={saving || undefined} aria-describedby={note}>
            {saving ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
            Save
          </Button>
          {unsaved ? <StatusLabel tone="warning">Unsaved changes</StatusLabel> : null}
        </div>
      </StickyBar>

      <div className={sideColumn}>
        <p id={note} className="type-caption -mt-3">
          Saving changes this {noun} everywhere it is used. A new description shows on the website at once.
        </p>
        {children}
      </div>

      <LeaveGuard active={unsaved && !opening} own={element} />
    </form>
  );
}

/* The page's places: the picture, then the texts, the Save bar and the rest. On a wide screen these three stand beside the picture. */
const layout = "flex flex-col gap-y-6 xl:grid xl:max-w-(--container-content) xl:grid-cols-[minmax(0,1fr)_26rem] xl:grid-rows-[auto_auto_1fr] xl:items-start xl:gap-x-10";
const mainColumn = "flex min-w-0 flex-col gap-8 xl:col-start-1 xl:row-span-3";
const sideColumn = "flex min-w-0 max-w-(--container-text) flex-col gap-8 xl:col-start-2";

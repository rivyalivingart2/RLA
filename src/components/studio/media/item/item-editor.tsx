"use client";

import { LoaderCircle } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { TextField, Translations } from "@/components/studio/products/editor/localized-field";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { StickyBar } from "@/components/studio/sticky-bar";
import { Button } from "@/components/ui/button";
import { Radio } from "@/components/ui/choice";
import { StatusLabel } from "@/components/ui/notice";
import { uploadLimits } from "@/features/media/rules";
import { saveMediaAction } from "@/features/media/studio-actions";
import { FocusPoint } from "./focus-point";
import { detailsOf, followServer, formOf, nounOf, problemsOf, sameForm, shows, type EditedItem, type ItemForm, type ItemProblems } from "./item-doc";
import { VideoPlayer } from "./video-player";

type Message = { tone: "success" | "info" | "error"; text: string; loggedOut?: boolean };

type ItemEditorProps = {
  item: EditedItem;
  /** Only the owner says whether the item is a design visualization. */
  owner: boolean;
  /** What stands under the form: the facts, where the item is used, and deleting it. */
  children: ReactNode;
};

/**
 * One picture or video of the library: looking at it, choosing the point that
 * stays in view, and its texts. One Save for all of it. Nothing is saved by
 * itself, and what was typed stays until it is saved, whatever the server says.
 */
export function ItemEditor({ item, owner, children }: ItemEditorProps) {
  const [form, setForm] = useState(() => formOf(item));
  /** The form as the server has it. Anything else on the page is unsaved. */
  const [saved, setSaved] = useState(form);
  /** The data the form last compared itself with. */
  const [seen, setSeen] = useState(item);
  const [problems, setProblems] = useState<ItemProblems>({});
  const [message, setMessage] = useState<Message | null>(null);
  const [saving, startSaving] = useTransition();
  const element = useRef<HTMLFormElement>(null);
  const note = useId();
  const kindName = useId();
  // What the last save said is old news when the person comes back to the page.
  useLayoutEffect(() => () => setMessage(null), []);

  // New data from the server, looked at while nothing is on its way: what was changed here stays.
  if (item !== seen && !saving) {
    const now = formOf(item);
    setSeen(item);
    setForm(followServer(form, saved, now));
    setSaved(now);
  }

  const noun = nounOf(item.kind);
  const unsaved = !sameForm(form, saved);

  const change = (patch: Partial<ItemForm>) => {
    setForm((before) => ({ ...before, ...patch }));
    setMessage(null);
    // A mistake is pointed out until its field is changed.
    setProblems((before) => ({ alt: patch.alt ? undefined : before.alt, caption: patch.caption ? undefined : before.caption }));
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setMessage(null);
    const details = detailsOf(item.id, form, saved);
    const found = problemsOf(details);
    setProblems(found ?? {});
    if (found) {
      if (found.other) setMessage({ tone: "error", text: found.other });
      // Once the fields are marked, to the first of them.
      requestAnimationFrame(() => element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    if (!unsaved) return setMessage({ tone: "info", text: "There is nothing new to save." });
    startSaving(async () => {
      try {
        const result = await saveMediaAction(details);
        if (!result.ok) return setMessage({ tone: "error", text: result.error, loggedOut: result.loggedOut });
        // What was sent is saved. Anything typed while it was on its way is still unsaved.
        setSaved(form);
        setMessage({ tone: "success", text: result.message });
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

  return (
    <form
      ref={element}
      onSubmit={save}
      noValidate
      className="flex flex-col gap-y-6 xl:grid xl:max-w-(--container-content) xl:grid-cols-[minmax(0,1fr)_26rem] xl:grid-rows-[auto_auto_1fr] xl:items-start xl:gap-x-10"
    >
      <div className="flex min-w-0 flex-col gap-8 xl:col-start-1 xl:row-span-3">
        {item.videoSrc ? <VideoPlayer src={item.videoSrc} label={item.alt.en} poster={item.src} width={item.width} height={item.height} /> : null}
        {item.src ? (
          <FocusPoint
            picture={{ src: item.src, srcSet: item.srcSet, width: item.width, height: item.height }}
            alt={item.kind === "video" ? "The still of this video" : item.alt.en}
            hint={`${item.kind === "video" ? "This is the still that stands for the video until it plays. " : ""}Press the most important spot. When the picture is cut to fit, this spot stays visible.`}
            point={form.point}
            onChange={(point) => change({ point })}
          />
        ) : item.kind === "image" ? (
          <p className="text-warning">This picture cannot be shown: its file is missing.</p>
        ) : null}
      </div>

      <div className="flex min-w-0 max-w-(--container-text) flex-col gap-5 max-xl:mt-4 xl:col-start-2">
        <h2 className="type-studio-heading">Description and caption</h2>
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
        <TextField label="Caption" error={problems.caption} value={form.caption.en} onChange={(en) => change({ caption: { ...form.caption, en } })} max={uploadLimits.caption} rows={2} optional />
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
              <Radio key={String(visualization)} name={kindName} checked={form.visualization === visualization} onChange={() => change({ visualization })}>
                {shows(item.kind, visualization)}
              </Radio>
            ))}
            <p className="type-caption">Choose the second only for a piece that was really made.</p>
          </fieldset>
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
              {message.loggedOut ? (
                <a href="/studio" target="_blank" rel="noopener" className="flex min-h-11 w-fit items-center text-accent-strong underline underline-offset-4">
                  Open Studio in a new tab
                </a>
              ) : null}
            </span>
          ) : null}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" aria-disabled={saving || undefined} aria-busy={saving || undefined} aria-describedby={note}>
            {saving ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
            Save
          </Button>
          {unsaved ? <StatusLabel tone="warning">Unsaved changes</StatusLabel> : null}
        </div>
      </StickyBar>

      <div className="flex min-w-0 max-w-(--container-text) flex-col gap-8 xl:col-start-2">
        <p id={note} className="type-caption -mt-3">
          Saving changes this {noun} everywhere it is used. A new description shows on the website at once.
        </p>
        {children}
      </div>

      <LeaveGuard active={unsaved} own={element} />
    </form>
  );
}

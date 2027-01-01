"use client";

import type { Editor } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { richLook } from "@/components/site/rich-look";
import { Hint } from "@/components/studio/editor/editor-parts";
import { useWindow } from "@/components/studio/use-window";
import { Notice } from "@/components/ui/notice";
import { docProblem, mediaIdsOf, richDocLimits, sizeOf } from "@/features/content/rich-doc";
import { pick } from "@/i18n/localized";
import { siteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import { AreaFrame, textBox, WaitingText } from "./area-frame";
import { rememberPicture, useChosenPictures } from "./chosen-pictures";
import { LinkDialog, type LinkQuestion } from "./link-dialog";
import { PasteRules } from "./paste";
import { addPicture, chosenPicture } from "./picture-moves";
import { PicturesContext, ShownPicture } from "./picture-view";
import { textParts } from "./schema";
import { roomAround } from "./stay-in-view";
import { controlKey, Toolbar } from "./toolbar";
import { useReports, withLine } from "./use-reports";
import type { WritingAreaProps } from "./writing-area";

/** The addresses this website has: the one visitors know and the one Studio is open at. */
const ownSites = () => [siteConfig.url, typeof window === "undefined" ? siteConfig.url : window.location.origin];
/** "1. " and "- " at the start of a line make a list, as in Word. Stars and dashes around words stay what they are. The list is made once: another one at every drawing would have the editor set up again while someone types. */
const typedRules = ["bulletList", "orderedList"];
const number = (value: number) => value.toLocaleString("en-IN");

/** The editor itself. See `WritingArea`, which loads it. */
export function Area({ label, lang, value, onChange, problem, describedBy, pictures, pickPicture }: WritingAreaProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  /** The editor the cursor has been in. Before it was in the text, a picture goes to the end of it. */
  const visited = useRef<Editor | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** What came of moving a picture. `count` changes each time, so the same words are read out again. */
  const [move, setMove] = useState({ count: 0, said: "" });
  const [broken, setBroken] = useState(false);
  const [linkOpen, setLinkOpen, linkLife] = useWindow();
  const [question, setQuestion] = useState<LinkQuestion>({ href: "", needsWords: false });

  const wrong = problem ?? docProblem(value) ?? undefined;
  const described = [describedBy, wrong && `${id}-problem`, `${id}-keys`].filter(Boolean).join(" ");

  // What the editor is made of stays the same for its whole life, or it would be made anew while someone types.
  const [content] = useState(() => withLine(value));
  const [extensions] = useState(() => [
    ...textParts({ ownSites: ownSites(), look: richLook, picture: ShownPicture.configure({ tell: (said) => setMove((before) => ({ count: before.count + 1, said })) }) }),
    PasteRules.configure({ ownSites: ownSites(), tell: setNote }),
    Placeholder.configure({ placeholder: "Write here, or paste from Word or a web page." }),
  ]);
  const editorProps = useMemo(() => {
    const room = roomAround(`${id}-text`);
    return {
      attributes: {
        id: `${id}-text`,
        "aria-labelledby": `${id}-label`,
        "aria-describedby": described,
        "aria-multiline": "true",
        ...(wrong ? { "aria-invalid": "true" } : {}),
        lang,
        class: cn(textBox, "outline-none"),
      },
      // Tab goes on to the next field, also from a list. True only means that the editor leaves the key alone.
      handleDOMEvents: { keydown: (_: unknown, event: globalThis.KeyboardEvent) => event.key === "Tab" },
      scrollMargin: room,
      scrollThreshold: room,
    };
  }, [id, described, wrong, lang]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content,
    editorProps,
    enableContentCheck: true,
    onContentError: () => setBroken(true),
    enableInputRules: typedRules,
    enablePasteRules: false,
    onUpdate: () => changed(),
    // What was said of a picture is over once the cursor is somewhere else.
    onSelectionUpdate: () => setMove((before) => (before.said ? { ...before, said: "" } : before)),
    onBlur: () => flush(),
    onFocus: ({ editor: current }) => {
      visited.current = current;
    },
  });
  const { changed, flush } = useReports({ editor, value, onChange, onBroken: () => setBroken(true) });

  const chosenHere = useChosenPictures();
  const known = useMemo(() => ({ ...chosenHere, ...pictures }), [chosenHere, pictures]);
  const focus = (current: Editor) => {
    if (!current.isDestroyed) current.commands.focus();
  };

  /** Opens the library, and does something with the picture chosen there once its window is closing. */
  const choose = (current: Editor, use: (mediaId: string) => void) =>
    pickPicture(mediaIdsOf(value), (picture) => {
      rememberPicture(picture.id, picture);
      setTimeout(() => {
        if (current.isDestroyed) return;
        use(picture.id);
        focus(current);
      });
    });
  const context = {
    pictures: known,
    lang,
    onChange: (current: Editor, at: number) =>
      choose(current, (mediaId) => {
        const node = current.state.doc.nodeAt(at);
        if (node?.type.name === "picture") current.chain().setNodeSelection(at).updateAttributes("picture", { mediaId }).run();
      }),
  };
  const choosePicture = () => {
    if (!editor) return;
    const atEnd = visited.current !== editor;
    choose(editor, (mediaId) => addPicture(editor, mediaId, atEnd));
  };

  const askLink = () => {
    if (!editor || chosenPicture(editor.state)) return;
    const href = String(editor.getAttributes("link").href ?? "");
    setQuestion({ href, needsWords: !href && editor.state.selection.empty });
    setLinkOpen(true);
  };
  const saveLink = (href: string, words: string) => {
    setLinkOpen(false);
    if (!editor) return;
    const mark = { type: "link", attrs: { href } };
    if (words) return void editor.commands.insertContent({ type: "text", text: words, marks: [mark] });
    // A double press on a word often takes the space after it, which is no part of the link. The cursor ends up behind it, so the next letter does not take its place.
    editor
      .chain()
      .extendMarkRange("link")
      .command(({ tr, commands }) => {
        const { from, to, $from, $to } = tr.selection;
        const first = tr.doc.textBetween(from, Math.min(to, $from.end()), "", "-");
        const last = tr.doc.textBetween(Math.max(from, $to.start()), to, "", "-");
        const range = { from: from + first.length - first.trimStart().length, to: to - last.length + last.trimEnd().length };
        return range.from >= range.to || commands.setTextSelection(range);
      })
      .setMark("link", mark.attrs)
      .command(({ tr, commands }) => commands.setTextSelection(tr.selection.to))
      .run();
  };
  const removeLink = () => {
    setLinkOpen(false);
    editor
      ?.chain()
      .extendMarkRange("link")
      .unsetMark("link")
      .command(({ tr, commands }) => commands.setTextSelection(tr.selection.to))
      .run();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Only keys pressed in the text itself, not in the caption of a picture.
    if (!editor || event.target !== editor.view.dom) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      askLink();
    } else if (event.altKey && event.key === "F10") {
      event.preventDefault();
      box.current?.querySelector<HTMLElement>("[role=toolbar]")?.focus();
    }
  };

  const picture = useEditorState({ editor, selector: ({ editor: current }) => (current && !current.isDestroyed ? (chosenPicture(current.state)?.node.attrs.mediaId as string | undefined) : undefined) });
  const size = useMemo(() => sizeOf(value), [value]);
  const key = editor ? controlKey() : "Ctrl";

  if (broken) {
    return (
      <Notice tone="error" title={`${label} could not be opened here`}>
        It holds something this page does not know, so it cannot be changed here. Nothing is lost: what was saved stays as it is. Please tell whoever looks after the website.
      </Notice>
    );
  }
  return (
    <AreaFrame
      id={id}
      label={label}
      onLabel={() => editor && focus(editor)}
      below={
        <>
          {/* Both lines are always here, so a screen reader hears them change. */}
          <p role="status" className={cn("text-(length:--text-small) text-muted", !note && "sr-only")}>
            {note}
          </p>
          <p role="status" className="sr-only">
            {picture ? `Picture chosen: ${pick(known[picture]?.alt, lang) || "no longer in the library"}. Tab goes to its caption and its buttons. Delete removes it.` : ""}
          </p>
          <p role="status" className="sr-only">
            <span key={move.count}>{move.said}</span>
          </p>
          {wrong ? (
            <div id={`${id}-problem`}>
              <Hint tone="error">{wrong}</Hint>
            </div>
          ) : null}
          {size.characters >= richDocLimits.characters * 0.9 ? <Hint>{`${number(size.characters)} of ${number(richDocLimits.characters)} characters`}</Hint> : null}
          {size.blocks >= richDocLimits.blocks * 0.9 ? <Hint>{`${number(size.blocks)} of ${number(richDocLimits.blocks)} paragraphs, headings, points and pictures`}</Hint> : null}
          <p id={`${id}-keys`} className="type-caption sr-only md:not-sr-only">
            {key} B bold, {key} I italic, {key} K link, {key} Z undo. Alt F10 goes to the buttons.
          </p>
        </>
      }
    >
      <div ref={box} onKeyDown={onKeyDown}>
        {/* Made anew when the editor is there, or its tools would stay off until something happens in the text. */}
        <Toolbar key={editor ? "ready" : "waiting"} editor={editor} controls={`${id}-text`} onLink={askLink} onPicture={choosePicture} />
        {editor ? null : <WaitingText doc={value} lang={lang} />}
        <PicturesContext.Provider value={context}>
          <EditorContent
            editor={editor}
            className={cn(
              "[&_.is-editor-empty]:before:pointer-events-none [&_.is-editor-empty]:before:float-left [&_.is-editor-empty]:before:h-0 [&_.is-editor-empty]:before:text-muted [&_.is-editor-empty]:before:content-[attr(data-placeholder)]",
              // The cursor beside a picture, where there is no text for it to stand in. The editor's own rule makes it black.
              "[&_.ProseMirror-gapcursor]:after:border-accent!",
            )}
          />
        </PicturesContext.Provider>
      </div>
      <LinkDialog key={linkLife} open={linkOpen} question={question} ownSites={ownSites()} onSave={saveLink} onRemove={removeLink} onClose={() => setLinkOpen(false)} onClosed={() => editor && focus(editor)} />
    </AreaFrame>
  );
}

"use client";

import type { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { createContext, useContext, useId, useState } from "react";
import { SitePicture } from "@/components/site/picture";
import { pictureShape, richLook, sentence } from "@/components/site/rich-look";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LocalizedText } from "@/db/schema";
import { richDocLimits } from "@/features/content/rich-doc";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import { cn } from "@/lib/utils";
import { movePicture, neighbourOf } from "./picture-moves";
import { Picture } from "./schema";

/** A library picture as the writing area shows it: one the server sent with the text, or one just chosen in the library. */
export type WritingPicture = {
  src: string | null;
  srcSet?: string;
  width?: number | null;
  height?: number | null;
  focalX?: number;
  focalY?: number;
  alt: LocalizedText;
  caption?: LocalizedText | null;
  visualization: boolean;
};

/** What the pictures in the text need from the area around them. */
export const PicturesContext = createContext<{ pictures: Record<string, WritingPicture>; lang: Locale; onChange: (editor: Editor, at: number) => void }>({ pictures: {}, lang: "en", onChange: () => {} });

/** What the picture part is told: where to say that a picture was moved, or that it cannot go further. */
type PictureOptions = { tell: (said: string) => void };

/** The picture part of the schema, drawn by `PictureView`. It can also be moved with Alt and the arrow keys. */
export const ShownPicture = Picture.extend<PictureOptions>({
  addOptions: () => ({ tell: () => {} }),
  addNodeView: () => ReactNodeViewRenderer(PictureView, { className: richLook.picture }),
  addKeyboardShortcuts() {
    const move = (by: -1 | 1) => () => {
      const { selection } = this.editor.state;
      if (!(selection instanceof NodeSelection) || selection.node.type !== this.type) return false;
      this.options.tell(movePicture(this.editor, selection.from, by).said);
      return true;
    };
    return { "Alt-ArrowUp": move(-1), "Alt-ArrowDown": move(1) };
  },
});

/**
 * A picture in the text, as it will stand on the website. Pressed, or reached
 * with the arrow keys, it is chosen: it gets a gold edge and, under it, its
 * caption and what can be done with it. Tab goes from one to the next.
 */
function PictureView({ node, selected, editor, extension, getPos, updateAttributes }: ReactNodeViewProps) {
  const { pictures, lang, onChange } = useContext(PicturesContext);
  const { mediaId, caption } = node.attrs as { mediaId: string; caption: string };
  const picture = pictures[mediaId] as WritingPicture | undefined;
  const shape = pictureShape({ width: picture?.width ?? undefined, height: picture?.height ?? undefined });
  const alt = pick(picture?.alt, lang);
  // Words chosen across a picture take it in as well, but its tools are for a picture chosen by itself.
  const chosen = selected && editor.state.selection instanceof NodeSelection;
  const libraryCaption = pick(picture?.caption, lang);
  const line = caption.trim() || libraryCaption.trim();
  const place = (action: (at: number) => void) => () => {
    const at = getPos();
    if (at !== undefined) action(at);
  };
  const standsAt = chosen ? getPos() : undefined;
  const move = (by: -1 | 1) => ({
    // At that end of the text already. The button stays, and a press with the keyboard says so.
    "aria-disabled": (standsAt !== undefined && !neighbourOf(editor.state.doc, standsAt, by)) || undefined,
    onClick: place((at) => {
      const { moved, said } = movePicture(editor, at, by);
      (extension.options as PictureOptions).tell(said);
      if (moved) editor.view.focus();
    }),
  });

  return (
    <NodeViewWrapper as="figure">
      <div
        data-drag-handle
        className={cn("relative grid place-items-center overflow-hidden rounded-(--radius-image) border border-line bg-background", shape < 1 && "max-w-md", selected && "outline-2 outline-offset-2 outline-gold")}
        style={picture?.src ? { aspectRatio: shape } : undefined}
      >
        {picture?.src ? (
          <SitePicture picture={{ src: picture.src, srcSet: picture.srcSet, width: picture.width ?? undefined, height: picture.height ?? undefined, focalX: picture.focalX, focalY: picture.focalY }} alt={alt} sizes="(min-width: 768px) 42rem, 92vw" frame={shape} className="pointer-events-none" />
        ) : (
          <p className="type-studio-body px-4 py-10 text-center text-warning" lang="en">
            {picture ? "This picture cannot be shown yet, so visitors will not see it." : "This picture is no longer in the library. Choose another one, or remove it."}
          </p>
        )}
      </div>
      <figcaption className={cn("type-caption mt-3", shape < 1 && "max-w-md")}>{picture?.visualization ? `${line && sentence(line)} Design visualization` : line}</figcaption>
      {chosen ? (
        <div lang="en" className="type-studio-body mt-3 flex flex-col gap-3">
          <CaptionField
            value={caption}
            lang={lang}
            placeholder={libraryCaption}
            onChange={(next) => updateAttributes({ caption: next })}
            onEnter={place((at) => {
              const { doc, tr, schema } = editor.state;
              const after = at + node.nodeSize;
              if (!doc.nodeAt(after)?.isTextblock) tr.insert(after, schema.nodes.paragraph.create());
              editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)));
              editor.view.focus();
            })}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="min-h-11" aria-haspopup="dialog" onClick={place((at) => onChange(editor, at))}>
              Change picture
            </Button>
            <Button variant="ghost" size="sm" className="min-h-11" {...move(-1)}>
              Move up
            </Button>
            <Button variant="ghost" size="sm" className="min-h-11" {...move(1)}>
              Move down
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11"
              onClick={() => {
                editor.chain().deleteSelection().focus().run();
              }}
            >
              Remove picture
            </Button>
          </div>
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}

type CaptionFieldProps = { value: string; lang: Locale; placeholder: string; onChange: (caption: string) => void; onEnter: () => void };

/** The caption. What is typed is kept here as well, because the text answers a moment later and the cursor would jump to the end. */
function CaptionField({ value, lang, placeholder, onChange, onEnter }: CaptionFieldProps) {
  const id = useId();
  const [typed, setTyped] = useState(value);
  const [known, setKnown] = useState(value);
  // Changed from somewhere else, such as by Undo.
  if (value !== known) {
    setKnown(value);
    if (value !== typed) setTyped(value);
  }
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-(length:--text-small) font-semibold">
        Caption <span className="font-normal text-muted">(optional)</span>
      </label>
      <Input
        id={id}
        value={typed}
        lang={lang}
        placeholder={placeholder}
        maxLength={richDocLimits.caption}
        autoComplete="off"
        // While a picture is chosen the editor hides the cursor and the colour of chosen words in everything inside the text. This field keeps its own.
        className="caret-foreground! not-focus:selection:text-current focus:selection:bg-gold!"
        onChange={(event) => {
          setTyped(event.target.value);
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onEnter();
        }}
      />
    </div>
  );
}

import type { ReactNode } from "react";
import { plainText } from "@/features/content/rich-doc";
import type { RichDoc } from "@/features/content/types";
import type { Locale } from "@/i18n/config";

type AreaFrameProps = {
  /** The id of the area. Its label has the same with `-label`. */
  id: string;
  label: string;
  /** The tools and the text. */
  children: ReactNode;
  /** What is said about the text, under it. */
  below?: ReactNode;
  onLabel?: () => void;
};

/** The field around the text: its label, the edge, and the lines under it. */
export function AreaFrame({ id, label, children, below, onLabel }: AreaFrameProps) {
  return (
    <div className="flex flex-col gap-2">
      {/* A browser's own label cannot name an area like this one, so a press on the words is passed on by hand. */}
      <p id={`${id}-label`} onClick={onLabel} className="w-fit cursor-default text-(length:--text-small) font-semibold">
        {label}
      </p>
      <div className="group/writing rounded-(--radius-field) border border-control bg-surface transition-[border-color,box-shadow] duration-(--duration-micro) hover:border-gold has-[.tiptap:focus]:border-accent-strong has-[.tiptap:focus]:ring-2 has-[.tiptap:focus]:ring-accent/40">
        {children}
      </div>
      {below}
    </div>
  );
}

/** The type of the text and its room, the same while it is waited for. It is the website's: see `richLook`. */
export const textBox = "type-body min-h-64 p-4 font-sans wrap-anywhere md:min-h-96 md:p-6";

/** The words of the text while the editor is on its way. They can be read, and the page is as long as it will be. */
export function WaitingText({ doc, lang }: { doc: RichDoc; lang: Locale }) {
  return (
    <div aria-busy="true" lang={lang} className={`${textBox} whitespace-pre-line text-muted`}>
      {plainText(doc)}
    </div>
  );
}

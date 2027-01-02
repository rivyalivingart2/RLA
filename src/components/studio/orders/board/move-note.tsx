import { X } from "lucide-react";
import Link from "next/link";
import { LoginLink } from "@/components/studio/login-link";
import { noticeLink } from "@/components/studio/notice-link";
import { cn } from "@/lib/utils";
import { ReloadButton } from "../order/refused";
import type { Note } from "./use-board-moves";

/**
 * What became of the last move, at the bottom of the screen for as long as it
 * has something to say. The two lines are always on the page, so that a
 * screen reader hears them change.
 */
export function MoveNote({ note, onShow, onClose }: { note: Note | null; onShow: (note: Note) => void; onClose: () => void }) {
  const line = note && (
    <span key={note.id}>
      <span className="whitespace-nowrap font-semibold">{note.code}</span>
      {note.tone === "error" ? ". " : " "}
      {note.text}
    </span>
  );
  return (
    <div className={cn(note ? "sticky bottom-3 z-(--z-raised) mt-3 flex items-start gap-2 rounded-(--radius-card) bg-surface-raised py-1 pl-4 pr-1 shadow-menu" : "sr-only")}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4">
        <div className="min-w-0">
          <p role="status" className={note?.tone === "done" ? "py-2.5 text-success" : undefined}>
            {note?.tone === "done" ? line : null}
          </p>
          <p role="alert" className={note?.tone === "error" ? "py-2.5 text-error" : undefined}>
            {note?.tone === "error" ? line : null}
          </p>
        </div>
        {note?.offer?.kind === "show" ? (
          <button type="button" onClick={() => onShow(note)} className={noticeLink}>
            Show it there
          </button>
        ) : null}
        {note?.offer?.kind === "open" ? (
          <Link href={`/studio/orders/${note.code}`} className={noticeLink}>
            Open the order
          </Link>
        ) : null}
        {note?.offer?.kind === "reload" ? (
          <div className="py-1.5">
            <ReloadButton />
          </div>
        ) : null}
        {note?.offer?.kind === "login" ? <LoginLink /> : null}
      </div>
      {note ? (
        <button type="button" onClick={onClose} aria-label="Close this message" className="grid size-11 shrink-0 place-items-center rounded-(--radius-button) text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong">
          <X aria-hidden="true" className="size-5" />
        </button>
      ) : null}
    </div>
  );
}

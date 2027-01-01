"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/studio/confirm-dialog";
import { LoginLink } from "@/components/studio/login-link";
import { Sortable } from "@/components/studio/sortable";
import { unpublishedChanges } from "@/components/studio/status";
import { Button } from "@/components/ui/button";
import { StatusLabel } from "@/components/ui/notice";
import type { HomeSectionKey } from "@/features/home/sections";
import { showHomeSectionAction } from "@/features/home/studio-actions";
import { loginEnded } from "@/lib/auth/constants";
import { cn } from "@/lib/utils";
import { useArranged, useRowAction, type Said } from "./use-arranged";

/** One section, as the page on the server reads it. */
export type SectionRow = {
  key: HomeSectionKey;
  /** What Studio calls it. */
  name: string;
  /** The heading visitors read now, in English. */
  heading: string;
  visible: boolean;
  /** False for the opening, which is always shown and always first. */
  canArrange: boolean;
  hasDraft: boolean;
  /** Who saved the draft. */
  draftBy?: string;
  /** Why visitors do not see it yet although it is shown. */
  waitsFor?: string;
};

const nameOf = (section: SectionRow) => section.name;
const keyOf = (section: SectionRow) => section.key;
const rowClasses = "border-b border-line py-3";

/**
 * The sections of the home page in their order. The owner moves them, by
 * dragging or with the buttons, and hides or shows them; each change is saved
 * at once and visitors see it. Staff see the same list without the buttons.
 */
export function SectionsList({ sections, owner }: { sections: SectionRow[]; owner: boolean }) {
  const [said, setSaid] = useState<Said & { id: number }>({ id: 0, tone: "quiet", text: "" });
  const say = (next: Said) => setSaid((before) => ({ ...next, id: before.id + 1 }));
  const { shown, arrange } = useArranged(sections, say);
  const { doing, run } = useRowAction(say);
  const fixed = shown.filter((section) => !section.canArrange);
  const moving = shown.filter((section) => section.canArrange);

  if (!owner) {
    return (
      <ol role="list" aria-label="Sections, in the order visitors see them" className="mt-6 max-w-4xl">
        {sections.map((section, index) => (
          <li key={section.key} className={rowClasses}>
            <Row section={section} place={index + 1} />
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="mt-4 max-w-4xl">
      {/* Both lines are always here, so a screen reader hears them change. */}
      <div className="min-h-6 text-(length:--text-small)">
        <p role="status" className={said.tone === "done" ? "text-success" : "text-muted"}>
          {said.tone === "error" ? null : <span key={said.id}>{said.text}</span>}
        </p>
        <p role="alert" className="text-error">
          {said.tone === "error" ? <span key={said.id}>{said.text}</span> : null}
        </p>
        {said.text === loginEnded ? <LoginLink /> : null}
      </div>

      {fixed.map((section, index) => (
        <div key={section.key} className={rowClasses}>
          <Row section={section} place={index + 1} controls={<p className="text-(length:--text-small) text-muted max-md:pl-4">Always first</p>} />
        </div>
      ))}
      <Sortable items={moving} before={fixed.length} idOf={keyOf} nameOf={nameOf} onReorder={(next) => arrange([...fixed, ...next].map(keyOf))} label="Sections that can be moved, in the order visitors see them" itemClassName={cn(rowClasses, "bg-background")}>
        {(section, index, controls) => (
          <Row
            section={section}
            place={fixed.length + index + 1}
            controls={
              <>
                {/* One button for both ways, so it keeps keyboard focus. Only hiding asks. */}
                <ConfirmDialog
                  trigger={
                    <Button variant="ghost" size="sm" className="min-h-11" aria-disabled={doing !== null || undefined} aria-busy={doing === section.key || undefined}>
                      {doing === section.key ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
                      {section.visible ? "Hide" : "Show"}
                      <span className="sr-only"> {section.name}</span>
                    </Button>
                  }
                  title={`Hide ${section.name} from the home page?`}
                  confirm="Hide the section"
                  cancel="Keep it"
                  ask={section.visible}
                  blocked={doing !== null}
                  onConfirm={() => run(section.key, () => showHomeSectionAction({ key: section.key, visible: !section.visible }))}
                >
                  Visitors no longer see this section. Its words and pictures are kept, and you can show it again at any time.
                </ConfirmDialog>
                {controls}
              </>
            }
          />
        )}
      </Sortable>
    </div>
  );
}

/** One section: its place, its name as the way into its editor, the heading visitors read, and its state in words. The buttons have a line of their own on a phone. */
function Row({ section, place, controls }: { section: SectionRow; place: number; controls?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
      <div className="grid min-w-0 flex-1 basis-64 grid-cols-[1.75rem_minmax(0,1fr)] items-baseline">
        <span className="text-muted tabular-nums">{place}</span>
        <div className="min-w-0">
          <Link href={`/studio/pages/home/${section.key}`} className="inline-flex min-h-11 items-center font-semibold underline decoration-line-strong underline-offset-4 transition-colors duration-(--duration-micro) hover:text-accent-strong hover:decoration-current">
            {section.name}
          </Link>
          <p className="truncate text-muted">“{section.heading}”</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            <StatusLabel tone={section.visible && !section.waitsFor ? "success" : "neutral"}>{!section.visible ? "Hidden" : section.waitsFor ? "Not on the page yet" : "Shown"}</StatusLabel>
            {section.hasDraft ? <StatusLabel tone={unpublishedChanges.tone}>{unpublishedChanges.label}</StatusLabel> : null}
            {section.hasDraft && section.draftBy ? <span className="text-(length:--text-small) text-muted">saved by {section.draftBy}</span> : null}
          </p>
          {section.waitsFor ? <p className="mt-1 text-(length:--text-small) text-muted">{section.waitsFor}</p> : null}
        </div>
      </div>
      {controls ? <div className="flex items-center gap-2 max-md:basis-full max-md:pl-3">{controls}</div> : null}
    </div>
  );
}

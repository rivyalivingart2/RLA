"use client";

import { ChevronUp, LoaderCircle } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { StatusLabel } from "@/components/ui/notice";
import type { ProductStatus } from "@/db/schema";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { smallButton } from "./editor-parts";

/** What the editor is waiting for, so the right button shows that it is working. */
export type Doing = "save" | "publish" | "status" | "discard" | "restore" | "open";

/** The answer to the last action. `id` changes with every message, so the same words are announced again. */
export type Message = { id: number; tone: "success" | "info" | "error"; text: string };

const statusWords: Record<ProductStatus, { word: string; tone: "success" | "neutral" }> = {
  published: { word: "Published", tone: "success" },
  draft: { word: "Draft", tone: "neutral" },
  hidden: { word: "Hidden", tone: "neutral" },
};

type ActionBarProps = {
  /** The product's English name as it was last published: hiding and showing are about that version, not about the draft. */
  name: string;
  status: ProductStatus;
  /** The saved draft: who saved it and when, written out. */
  draft?: { savedBy: string; savedOn: string };
  /** True once the product has been public. */
  everPublished: boolean;
  owner: boolean;
  /** True when the page holds changes that are not saved. */
  dirty: boolean;
  busy: boolean;
  doing: Doing | null;
  message: Message | null;
  previewHref: string;
  onSave: () => void;
  onPublish: () => void;
  /** Preview was pressed with unsaved changes: the preview shows saved work only, so the bar says to save first. */
  onPreviewRefused: () => void;
  onStatus: (status: "published" | "hidden") => void;
  onDiscard: () => void;
};

/**
 * The editor's one bar of actions. It stays in view: at the bottom of the
 * screen on a phone, at the top of the main column on a wider screen. It shows
 * the product's status, whether a draft waits and whether anything is
 * unsaved, and it says what the last action did.
 *
 * On a phone only Save draft and Publish are always shown. "More" opens the
 * rest, so the bar leaves room for the page.
 */
export function ActionBar({ name, status, draft, everPublished, owner, dirty, busy, doing, message, previewHref, onSave, onPublish, onPreviewRefused, onStatus, onDiscard }: ActionBarProps) {
  const [more, setMore] = useState(false);
  const moreId = useId();
  const bar = useRef<HTMLDivElement>(null);
  // The opened "More" is closed when the page is left, so coming back shows the short bar.
  useLayoutEffect(() => () => setMore(false), []);

  // The bar lies over the page. The browser is told how much of the screen it takes, so whatever it scrolls
  // into view (the field that gets keyboard focus, a part jumped to) stops clear of the bar, not under it.
  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const page = document.documentElement;
    const tell = () => {
      const room = `${Math.ceil(element.getBoundingClientRect().height) + 12}px`;
      const atTop = getComputedStyle(element).top === "0px";
      page.style.scrollPaddingTop = atTop ? room : "";
      page.style.scrollPaddingBottom = atTop ? "" : room;
    };
    tell();
    const watcher = new ResizeObserver(tell);
    watcher.observe(element);
    // Its place changes with the width of the window, which need not change its height.
    window.addEventListener("resize", tell);
    return () => {
      watcher.disconnect();
      window.removeEventListener("resize", tell);
      page.style.scrollPaddingTop = "";
      page.style.scrollPaddingBottom = "";
    };
  }, []);

  const { word, tone } = statusWords[status];
  /** True while visitors can see the product. */
  const shown = status === "published";
  /** A button of the bar. While the editor waits for the server it stays where it is, keeps keyboard focus and does nothing. */
  const action = (label: string, what: Doing, onClick: (() => void) | undefined, variant: "primary" | "outline" | "ghost" = "outline"): ReactElement => (
    <Button variant={variant} size="sm" className="min-h-11" aria-disabled={busy || undefined} aria-busy={doing === what || undefined} onClick={busy ? undefined : onClick}>
      {doing === what ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
      {label}
    </Button>
  );

  return (
    <div
      ref={bar}
      role="region"
      aria-label="Save and publish"
      className={cn(
        "sticky bottom-0 z-(--z-header) order-last -mx-4 flex flex-col gap-2 border-t border-line bg-background/95 px-4 py-3 backdrop-blur-sm sm:-mx-8 sm:px-8",
        "md:top-0 md:bottom-auto md:order-none md:mx-0 md:border-t-0 md:border-b md:px-0",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <StatusLabel tone={tone}>{word}</StatusLabel>
        {draft ? <StatusLabel tone="info">Unpublished changes</StatusLabel> : null}
        {dirty ? <StatusLabel tone="warning">Unsaved changes</StatusLabel> : null}
        {draft ? (
          <span className={cn("text-(length:--text-small) text-muted md:inline", more ? "inline" : "hidden")}>
            Draft saved by {draft.savedBy || "someone"} on {draft.savedOn}
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {action("Save draft", "save", onSave, "primary")}
        {owner ? action("Publish", "publish", onPublish) : null}
        <button type="button" aria-expanded={more} aria-controls={moreId} onClick={() => setMore(!more)} className={cn(smallButton("ghost"), "md:hidden")}>
          More
          <ChevronUp aria-hidden="true" className={cn("transition-transform duration-(--duration-micro)", more && "rotate-180")} />
        </button>
        <div id={moreId} className={cn("flex-wrap items-center gap-2 md:flex md:basis-auto", more ? "flex basis-full" : "hidden")}>
          <a
            href={previewHref}
            target="_blank"
            rel="noopener"
            onClick={(event) => {
              if (!dirty) return;
              event.preventDefault();
              onPreviewRefused();
            }}
            className={smallButton("ghost")}
          >
            Preview
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          {/* One question for both ways, so the button stays the same button, and keeps keyboard focus, when the status changes. */}
          {owner && status !== "draft" ? (
            <ConfirmDialog
              trigger={action(shown ? "Hide" : "Show again", "status", undefined, "ghost")}
              title={shown ? `Hide ${name}?` : `Show ${name} on the website again?`}
              confirm={shown ? "Hide the product" : "Show it again"}
              cancel={shown ? "Keep it on the website" : "Keep it hidden"}
              blocked={busy}
              onConfirm={() => onStatus(shown ? "hidden" : "published")}
            >
              {shown
                ? "Visitors will no longer find it in the shop, and its page will not open. Nothing is deleted: you can show it again at any time."
                : `Visitors will see the version that was published before it was hidden.${draft ? " The unpublished changes stay a draft." : ""}`}
            </ConfirmDialog>
          ) : null}
          {draft ? (
            <ConfirmDialog trigger={action("Discard draft", "discard", undefined, "ghost")} title="Discard the draft?" confirm="Discard the draft" cancel="Keep the draft" danger blocked={busy} onConfirm={onDiscard}>
              The saved draft is thrown away{dirty ? ", together with what you have changed on this page since" : ""}. {everPublished ? "The page goes back to the published version, which visitors keep seeing." : "The page goes back to the product as it was first made."}
            </ConfirmDialog>
          ) : null}
        </div>
      </div>

      {/* Both lines are always here, so a screen reader hears them change. Empty, they take no room on a phone. */}
      <div className={cn("order-first text-(length:--text-small) md:order-none md:mb-0 md:min-h-5", !message && "-mb-2")}>
        <p role="status" className={message?.tone === "success" ? "text-success" : "text-foreground"}>
          {message && message.tone !== "error" ? <span key={message.id}>{message.text}</span> : null}
        </p>
        <p role="alert" className="text-error">
          {message?.tone === "error" ? <span key={message.id}>{message.text}</span> : null}
        </p>
      </div>
    </div>
  );
}

"use client";

import { Play } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { usePageLeft } from "@/components/use-page-left";
import type { DrawnPicture } from "@/features/media/address";
import { cn } from "@/lib/utils";
import { SitePicture } from "./picture";

type FilmProps = {
  /** The film's address. Nothing of it is loaded before the button is pressed (docs/HOSTING.md, "Traffic"). */
  src: string;
  /** Its still, or null: the frame then shows the button and the description. */
  still: DrawnPicture | null;
  /** What the film shows, for those who cannot see it or hear it. */
  description: string;
  /** The description stands beside the film already, so a frame without a still does not repeat it. */
  described?: boolean;
  labels: { play: string; failed: string };
  /** For the still, as for `SitePicture`. */
  sizes: string;
  frame?: number;
  /** The still is fetched at once. Only for a film at the top of a page. */
  priority?: boolean;
  /** The size and the look of the frame. */
  className?: string;
};

/** The film that plays now. Pressing another one stops it. */
let playing: HTMLVideoElement | null = null;

/**
 * A film of the library: its still with a button, and the player once the
 * button is pressed. It never plays by itself and never in a loop.
 */
export function Film({ src, still, description, described = false, labels, sizes, frame, priority = false, className }: FilmProps) {
  const [state, setState] = useState<"still" | "starting" | "playing" | "failed">("still");
  const player = useRef<HTMLVideoElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = state === "starting" || state === "playing";
  // It waits where it was, for when the visitor comes back.
  usePageLeft(() => player.current?.pause());

  const start = () => {
    // The player has to be there before the press is over: a browser lets a film begin with its sound only then.
    flushSync(() => setState("starting"));
    player.current?.focus();
    // A browser that refuses leaves the film waiting, with its own button to begin.
    player.current?.play().catch(() => {});
  };

  const fail = () => {
    const hadFocus = document.activeElement === player.current;
    flushSync(() => setState("failed"));
    if (hadFocus) button.current?.focus();
  };

  return (
    <div className={cn("relative overflow-hidden", className, !still && "band-emerald")}>
      {/* The still stays until the first picture of the film is there. */}
      {still && state !== "playing" ? <SitePicture picture={still} alt="" sizes={sizes} frame={frame} priority={priority} /> : null}
      {open ? (
        <video
          ref={player}
          src={src}
          controls
          playsInline
          preload="none"
          aria-label={description}
          onPlay={({ currentTarget }) => {
            if (playing !== currentTarget) playing?.pause();
            playing = currentTarget;
          }}
          onLoadedData={() => setState("playing")}
          onError={fail}
          className={cn("absolute inset-0 size-full object-contain", state === "playing" && "bg-background")}
        >
          {labels.failed} {description}
        </video>
      ) : (
        <button
          ref={button}
          type="button"
          onClick={start}
          aria-label={labels.play.replace("{description}", description)}
          className="group absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center -outline-offset-4"
        >
          <span
            aria-hidden="true"
            className="grid size-16 shrink-0 place-items-center rounded-full border border-line-strong bg-scrim text-accent-strong backdrop-blur-sm transition-colors duration-(--duration-hover) group-hover:border-gold"
          >
            <Play className="ml-0.5 size-6" />
          </span>
          {still || described || state === "failed" ? null : (
            <span aria-hidden="true" className="type-caption line-clamp-4 max-w-sm">
              {description}
            </span>
          )}
        </button>
      )}
      {/* Here from the start, so that a screen reader says it when it is filled. */}
      <p role="status" className={state === "failed" ? "type-caption pointer-events-none absolute inset-x-0 bottom-0 bg-scrim p-3 text-center text-foreground" : "sr-only"}>
        {state === "failed" ? labels.failed : ""}
      </p>
    </div>
  );
}

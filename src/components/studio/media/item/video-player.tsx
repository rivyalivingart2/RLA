"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

type VideoPlayerProps = {
  src: string;
  /** What the video shows, in English. */
  label: string;
  /** Its still, shown until it plays. */
  poster: string | null;
  width: number | null;
  height: number | null;
};

/** A video with the browser's own controls. It never starts by itself. */
export function VideoPlayer({ src, label, poster, width, height }: VideoPlayerProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  // Next keeps a page that was left alive, out of sight. Its video must not go on being heard.
  useLayoutEffect(() => {
    const player = video.current;
    // On a page opened by its address the browser may have given up on the video before this code ran.
    if (player?.error) setFailed(true);
    return () => player?.pause();
  }, []);

  return (
    <div>
      <video
        ref={video}
        src={src}
        poster={poster ?? undefined}
        controls
        playsInline
        preload="metadata"
        aria-label={label || "Video"}
        onError={() => setFailed(true)}
        onLoadedMetadata={() => setFailed(false)}
        style={{ "--ratio": width && height ? width / height : 16 / 9 } as CSSProperties}
        className="aspect-(--ratio) w-[min(100%,calc(var(--most)*var(--ratio)))] rounded-(--radius-image) bg-surface [--most:60svh] md:[--most:70svh]"
      />
      <p role="status" className="text-(length:--text-small) text-warning">
        {failed ? <span className="mt-2 block">The video cannot be played here. Check your connection, or open this page in another browser.</span> : null}
      </p>
    </div>
  );
}

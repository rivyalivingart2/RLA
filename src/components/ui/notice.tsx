import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  success: { icon: CircleCheck, text: "text-success", tint: "bg-success-tint" },
  warning: { icon: TriangleAlert, text: "text-warning", tint: "bg-warning-tint" },
  error: { icon: CircleAlert, text: "text-error", tint: "bg-error-tint" },
  info: { icon: Info, text: "text-info", tint: "bg-info-tint" },
} as const;

export type Tone = keyof typeof tones;

type NoticeProps = {
  tone: Tone;
  /** What happened, in a few words. */
  title: ReactNode;
  /** What to do next. */
  children?: ReactNode;
  className?: string;
};

/**
 * A message about the result of an action: saved, needs attention, failed, or
 * simply worth knowing. Errors are announced to screen readers at once;
 * the others when the reader is free.
 */
export function Notice({ tone, title, children, className }: NoticeProps) {
  const { icon: Icon, text, tint } = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-(--radius-card) p-4", tint, className)}
    >
      {/* As tall as the title's first line, so the two share a middle at every text size. */}
      <span className="flex h-lh shrink-0 items-center leading-snug" aria-hidden="true">
        <Icon className={cn("size-5", text)} />
      </span>
      <div className="min-w-0">
        <p className={cn("font-semibold leading-snug", text)}>{title}</p>
        {children ? <div className="mt-1 text-(length:--text-small) leading-relaxed text-foreground">{children}</div> : null}
      </div>
    </div>
  );
}

/**
 * A short state beside a record in Studio, such as an order's status:
 * a coloured dot and the word. The word carries the meaning; the colour only helps.
 */
export function StatusLabel({ tone, children, className }: { tone: Tone | "neutral"; children: ReactNode; className?: string }) {
  const dot = tone === "neutral" ? "bg-muted" : { success: "bg-success", warning: "bg-warning", error: "bg-error", info: "bg-info" }[tone];
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap text-(length:--text-small) font-medium", className)}>
      <span aria-hidden="true" className={cn("size-2 rounded-full", dot)} />
      {children}
    </span>
  );
}

/** A quiet block that holds the place of content while it loads. Give it the size of what will replace it. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton rounded-(--radius-image)", className)} />;
}

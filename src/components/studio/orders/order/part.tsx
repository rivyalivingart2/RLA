"use client";

import { useId, type ReactNode } from "react";
import { usePartSaid } from "./page-said";

type PartProps = {
  title: string;
  /** Draws the part. `onDone` is told what the server says of a change that was made. `said` is the line that says it, for a part with `saidInside`. */
  children: (onDone: (text: string) => void, said: ReactNode) => ReactNode;
  /** The part places that line itself, because its end may be far from the button that was pressed. */
  saidInside?: boolean;
};

/** One part of the page of an order whose windows change something. Under it stands what was done last. */
export function Part({ title, children, saidInside = false }: PartProps) {
  const id = useId();
  const { said, say, heading } = usePartSaid();
  // Always on the page, so that a screen reader hears it change.
  const line = (
    <p role="status" className={said ? "mt-2 text-(length:--text-small) text-success" : "sr-only"}>
      {said ? <span key={said.id}>{said.text}</span> : null}
    </p>
  );
  return (
    <section aria-labelledby={id}>
      <h2 ref={heading} id={id} tabIndex={-1} className="type-studio-heading w-fit rounded-(--radius-button)">
        {title}
      </h2>
      {children(say, line)}
      {saidInside ? null : line}
    </section>
  );
}

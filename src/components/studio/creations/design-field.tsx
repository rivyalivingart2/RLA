"use client";

import { X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Hint } from "@/components/studio/editor/editor-parts";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Design } from "@/features/creations/studio";
import { designsFound, designsShown } from "./creation-doc";

type DesignFieldProps = {
  /** The product's reference, or null for none. */
  value: string | null;
  onChange: (productId: string | null) => void;
  designs: Design[];
  error?: string;
};

/** The product a creation was made from: the one that is chosen, and a search by name or reference to choose one. */
export function DesignField({ value, onChange, designs, error }: DesignFieldProps) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const chosen = designs.find((design) => design.id === value);
  const found = designsFound(designs, typed);
  const more = found.length - designsShown;

  const choose = (productId: string) => {
    onChange(productId);
    setTyped("");
    // The list of answers goes, and the pressed one with it.
    requestAnimationFrame(() => removeButton.current?.focus());
  };
  const remove = () => {
    search.current?.focus();
    onChange(null);
  };
  const state = !typed.trim() ? "" : found.length === 0 ? "No design matches. Try fewer letters, or its reference." : `${found.length} ${found.length === 1 ? "design matches" : "designs match"}.`;

  return (
    <div role="group" aria-labelledby={id} aria-describedby={`${id}-hint`} className="flex flex-col gap-2">
      <p id={id} className="text-(length:--text-small) font-semibold">
        Made from the design <span className="font-normal text-muted">(optional)</span>
      </p>
      <p id={`${id}-hint`} className="type-caption -mt-1">
        The page then links to it in the shop.
      </p>
      {value === null ? (
        <p className="text-muted">None chosen.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-2">
          <p className="min-w-0 wrap-anywhere">
            <span className="font-semibold">{chosen?.name ?? "A design that is not there any more"}</span>, {value}
          </p>
          <Button ref={removeButton} variant="ghost" size="sm" className="min-h-11" onClick={remove}>
            <X aria-hidden="true" />
            Take it out
            <span className="sr-only">: the design</span>
          </Button>
        </div>
      )}
      {chosen && !chosen.onWebsite ? <Hint tone="warning">Visitors cannot open this design in the shop now. The link is left out until they can.</Hint> : null}
      <Field label={value === null ? "Search by name or reference" : "Search for another"} error={error} className="sm:max-w-96">
        <Input ref={search} type="search" value={typed} onChange={(event) => setTyped(event.target.value)} maxLength={60} autoComplete="off" spellCheck={false} enterKeyHint="search" />
      </Field>
      <p role="status" className={state ? "text-(length:--text-small) text-muted" : "sr-only"}>
        {state}
      </p>
      {found.length > 0 ? (
        <ul role="list" aria-label="Designs found" className="rounded-(--radius-card) border border-line sm:max-w-96">
          {found.slice(0, designsShown).map((design) => (
            <li key={design.id} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => choose(design.id)} className="flex min-h-12 w-full flex-wrap items-baseline gap-x-3 px-3 py-2.5 text-left transition-colors duration-(--duration-micro) hover:bg-surface hover:text-accent-strong focus-visible:-outline-offset-2">
                <span className="wrap-anywhere">{design.name}</span>
                <span className="text-(length:--text-small) text-muted">{design.id}</span>
              </button>
            </li>
          ))}
          {more > 0 ? <li className="type-caption px-3 py-2">And {more} more. Type more of the name to find it.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

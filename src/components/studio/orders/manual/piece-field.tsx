"use client";

import { X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { designsFound, designsShown } from "@/components/studio/creations/creation-doc";
import { withoutEnd } from "@/components/studio/format";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Piece } from "./manual-doc";

type PieceFieldProps = {
  pieces: Piece[];
  /** The chosen piece, or null while there is none. */
  value: Piece | null;
  onChange: (piece: Piece | null) => void;
  error?: string;
};

/** Which piece of the shop was ordered: a search by name or reference, and the piece that was chosen. */
export function PieceField({ pieces, value, onChange, error }: PieceFieldProps) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const found = designsFound(pieces, typed);
  const more = found.length - designsShown;

  const choose = (piece: Piece) => {
    onChange(piece);
    setTyped("");
    // The search goes, and the pressed answer with it.
    requestAnimationFrame(() => change.current?.focus());
  };
  const remove = () => {
    onChange(null);
    requestAnimationFrame(() => search.current?.focus());
  };

  if (value) {
    return (
      <div role="group" aria-labelledby={id} className="flex flex-col gap-1">
        <p id={id} className="text-(length:--text-small) font-semibold">
          Piece
        </p>
        <div className="flex flex-wrap items-center gap-x-2">
          <p className="min-w-0 wrap-anywhere">
            <span className="font-semibold">{value.name}</span>, {value.id}
          </p>
          <Button ref={change} variant="ghost" size="sm" className="min-h-11" onClick={remove}>
            <X aria-hidden="true" />
            Choose another
          </Button>
        </div>
        <p className="type-caption">On the website: {withoutEnd(value.price)}.</p>
        {error ? <p className="text-(length:--text-small) text-error">{error}</p> : null}
      </div>
    );
  }
  const state = !typed.trim() ? "" : found.length === 0 ? "No piece matches. Try fewer letters, or its reference." : `${found.length} ${found.length === 1 ? "piece matches" : "pieces match"}.`;
  return (
    <div className="flex flex-col gap-2">
      <Field label="Search by name or reference" hint="For example DP014, or a word of the name." error={error} required>
        <Input
          ref={search}
          type="search"
          data-field="product"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Enter chooses the only answer. It never sends the form from here.
            event.preventDefault();
            if (found.length === 1) choose(found[0]);
          }}
          maxLength={60}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
      </Field>
      <p role="status" className={state ? "text-(length:--text-small) text-muted" : "sr-only"}>
        {state}
      </p>
      {found.length > 0 ? (
        <ul role="list" aria-label="Pieces found" className="rounded-(--radius-card) border border-line">
          {found.slice(0, designsShown).map((piece) => (
            <li key={piece.id} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => choose(piece)} className="flex min-h-12 w-full flex-wrap items-baseline gap-x-3 px-3 py-2.5 text-left transition-colors duration-(--duration-micro) hover:bg-surface hover:text-accent-strong focus-visible:-outline-offset-2">
                <span className="wrap-anywhere">{piece.name}</span>
                <span className="text-(length:--text-small) text-muted">{piece.id}</span>
              </button>
            </li>
          ))}
          {more > 0 ? <li className="type-caption px-3 py-2">And {more} more. Type more of the name to find it.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

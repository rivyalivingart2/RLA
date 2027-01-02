"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { smallButton } from "@/components/studio/editor/editor-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { usePageLeft } from "@/components/use-page-left";
import { notesLeftOut, type OrderCard } from "./card-doc";
import { CardSheet } from "./card-sheet";

/**
 * What belongs to the paper: its margins, and the order ID and the page
 * number at the foot of every sheet, as the sheets of a long order may be
 * parted. No size is given, so the choice of A4 or A5 in the print window
 * stands. The ID has only capitals, digits and hyphens.
 */
const paper = (orderCode: string) => `@page {
  margin: 12mm;
  @bottom-left { content: "${orderCode}"; font: 8.5pt sans-serif; }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8.5pt sans-serif; }
}
@media print { body { background: var(--print-paper); } }`;

/** Next keeps a page that was left, out of sight. Its rules for the paper must not reach whatever is printed next. */
const onlyWhileShown = (style: HTMLStyleElement | null) => {
  if (style) style.media = "";
  return () => {
    if (style) style.media = "not all";
  };
};

/**
 * The card of an order on the screen: the choices, the button that opens the
 * browser's print window, and the sheet as it will be printed. All choices
 * are off at every visit.
 */
export function CardScreen({ card }: { card: OrderCard }) {
  const [personal, setPersonal] = useState(false);
  const [withNotes, setWithNotes] = useState(false);
  const [withPhotos, setWithPhotos] = useState(false);
  /** Which photos have come (true) or could not be fetched (false). */
  const [come, setCome] = useState<Record<string, boolean>>({});
  usePageLeft(() => {
    setPersonal(false);
    setWithNotes(false);
    setWithPhotos(false);
    setCome({});
  });

  const failed = withPhotos ? card.photos.filter((id) => come[id] === false) : [];
  const loading = withPhotos && card.photos.some((id) => come[id] === undefined);
  const showPhotos = (shown: boolean) => {
    setWithPhotos(shown);
    setCome({});
  };

  return (
    <>
      <style ref={onlyWhileShown}>{paper(card.orderCode)}</style>
      <section aria-label="Print this card" className="mx-auto w-full max-w-[210mm] px-4 py-4 lg:px-0 print:hidden">
        <Link href={`/studio/orders/${card.orderCode}`} className={`${smallButton("ghost")} -ml-4`}>
          <ArrowLeft aria-hidden="true" />
          Back to the order
        </Link>
        <div className="mt-1">
          <Checkbox checked={personal} onChange={(event) => setPersonal(event.target.checked)}>
            With the customer&apos;s name, phone and address
          </Checkbox>
          {personal ? (
            <p className="mb-2 pl-9 text-(length:--text-small) text-warning">
              {card.customer.address.length > 0 ? "This print shows where the customer lives. Tear it up when the parcel is gone." : "There is no address yet. Only the name and the phone number are printed."}
            </p>
          ) : null}
          {card.studioNotes.length > 0 ? (
            <Checkbox checked={withNotes} onChange={(event) => setWithNotes(event.target.checked)}>
              With the studio&apos;s notes ({card.studioNotes.length})
            </Checkbox>
          ) : null}
          {withNotes ? <p className="mb-2 pl-9 text-(length:--text-small) text-warning">They are printed as they were written. Look for a price, a name or a phone number in them before you print.</p> : null}
          {card.photos.length > 0 ? (
            <Checkbox checked={withPhotos} onChange={(event) => showPhotos(event.target.checked)}>
              With the reference photos ({card.photos.length})
            </Checkbox>
          ) : null}
        </div>
        {card.receipt && !personal ? <p className="mt-2 text-(length:--text-small) text-warning">{card.receipt}</p> : null}
        {card.studioNotes.length > 0 && !withNotes ? <p className="mt-2 text-(length:--text-small) text-warning">{notesLeftOut(card.studioNotes.length)}</p> : null}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button size="sm" className="min-h-11" aria-disabled={loading || undefined} onClick={loading ? undefined : () => window.print()}>
            <Printer aria-hidden="true" />
            Print
          </Button>
          <p role="status" className="text-(length:--text-small) text-muted">
            {loading ? "Loading the photos…" : "Choose A4 or A5 in the print window."}
          </p>
        </div>
        {failed.length > 0 ? (
          <div role="alert" className="mt-2 text-(length:--text-small) text-error">
            <p>{failed.length === 1 ? "One photo could not be loaded, so it is not on the card." : `${failed.length} photos could not be loaded, so they are not on the card.`} Your login may have ended: open Studio in a new tab, log in, and try again here.</p>
            <Button variant="ghost" size="sm" className="-ml-4 min-h-11" onClick={() => setCome(Object.fromEntries(Object.entries(come).filter(([, there]) => there)))}>
              Load the photos again
            </Button>
          </div>
        ) : null}
        <p className="type-caption mt-2">What the customer wrote is printed as it is, also a name in it. The card itself never shows the price.</p>
      </section>
      <main className="flex-1 pb-8 print:p-0">
        <CardSheet card={card} personal={personal} studioNotes={withNotes} photos={withPhotos ? card.photos.filter((id) => come[id] !== false) : []} onPhoto={(id, there) => setCome((before) => ({ ...before, [id]: there }))} />
      </main>
    </>
  );
}

import { useId } from "react";
import { counted } from "@/components/studio/format";

/** What the customer asked for, exactly as it came in, with their photos. Nothing here can ever be edited. */
export function BriefPart({ byHand, rows, photos }: { byHand: boolean; rows: [question: string, answer: string][]; photos: { id: string }[] }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="type-studio-heading">
        {byHand ? "What the customer asked for" : "What the customer sent"}
      </h2>
      {byHand ? <p className="type-caption mt-1">This cannot be edited. Was the name or the phone number typed in wrongly? Cancel this order and add it again. Write any other change in a note.</p> : null}
      <dl className="mt-1">
        {rows.map(([question, answer], index) => (
          <div key={`${index} ${question}`} className="grid gap-x-6 gap-y-0.5 border-b border-line py-2.5 sm:grid-cols-[13rem_minmax(0,1fr)]">
            <dt className="text-(length:--text-small) text-muted wrap-anywhere">{question}</dt>
            <dd className="whitespace-pre-line wrap-anywhere">{answer}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-(length:--text-small) text-muted">{photos.length === 0 ? "No reference photos." : counted(photos.length, "reference photo", "reference photos")}</p>
      {photos.length > 0 ? (
        <ul role="list" className="mt-2 grid max-w-xl grid-cols-3 gap-3">
          {photos.map((photo, index) => (
            <li key={photo.id}>
              <a href={`/studio/files/order/${photo.id}`} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-(--radius-image) border border-line bg-surface">
                {/* A private file, served only to logged-in staff, so it is not run through the public image optimizer. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/studio/files/order/${photo.id}`} alt={`Reference photo ${index + 1} of ${photos.length}, opens in a new tab`} loading="lazy" className="aspect-square w-full object-cover" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

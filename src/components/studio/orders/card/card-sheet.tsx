import { SitePicture } from "@/components/site/picture";
import type { OrderCard } from "./card-doc";

type CardSheetProps = {
  card: OrderCard;
  /** With the customer's name, phone and address, for the parcel. */
  personal: boolean;
  /** With the studio's own notes, where what changed since the order came in is written down. */
  studioNotes?: boolean;
  /** The reference photos to draw, by their database ids. */
  photos: string[];
  /** Told when a photo is there, or could not be fetched. */
  onPhoto?: (id: string, there: boolean) => void;
};

/**
 * The sheet itself, black on white, the same on the screen and on paper. How
 * it looks is in order-card.css. Without `personal` it names nobody, except
 * where the customer wrote a name in an answer.
 */
export function CardSheet({ card, personal, studioNotes = false, photos, onPhoto }: CardSheetProps) {
  const { orderCode, picture, customer } = card;
  return (
    <article className="order-card" aria-label={`Order card ${orderCode}`}>
      <header className="order-card-head">
        <h1>{orderCode}</h1>
        <p className="order-card-needed">{card.needed}</p>
      </header>

      <div className="order-card-piece" data-picture={picture ? "" : undefined}>
        {picture ? (
          <figure>
            <div className="order-card-frame">
              {/* Drawn 38 mm wide, and paper shows about three times the detail of a screen. */}
              <SitePicture picture={picture} alt={picture.alt} sizes="480px" frame={4 / 5} priority />
            </div>
            <figcaption className="order-card-small">{picture.visualization ? "Design visualization" : "Photo of a real finished piece"}</figcaption>
          </figure>
        ) : null}
        <div>
          <h2 className="order-card-name">{card.piece}</h2>
          <p className="order-card-size">
            {card.variant ? `${card.variant}. ` : null}
            <strong>{card.quantity === 1 ? "1 piece" : `${card.quantity} pieces`}</strong>
          </p>
          {card.reference ? <p>Reference {card.reference}</p> : null}
          <div className="order-card-approval">
            {card.approved ? (
              <p>
                <strong>Approved by the customer:</strong> {card.approved}
              </p>
            ) : null}
            {card.notApproved ? (
              <p>
                <strong>Not approved yet:</strong> {card.notApproved}
              </p>
            ) : null}
            {card.starts ? <p>{card.starts}</p> : null}
          </div>
        </div>
      </div>

      {/* Before what the customer asked for, because a note may change it. */}
      {studioNotes && card.studioNotes.length > 0 ? (
        <section>
          <h2>Notes of the studio, the newest first</h2>
          <ul className="order-card-studio">
            {card.studioNotes.map(({ body, by }, index) => (
              <li key={index}>
                <p className="order-card-notes">{body}</p>
                <p className="order-card-small">{by}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {card.answers.length > 0 ? (
        <section>
          <h2>What the customer asked for</h2>
          <dl>
            {card.answers.map(({ question, answer }, index) => (
              <div key={index}>
                <dt>{question}</dt>
                <dd>{answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {card.notes ? (
        <section>
          <h2>{card.byHand ? "Notes on the order" : "Customer's notes"}</h2>
          <p className="order-card-notes">{card.notes}</p>
        </section>
      ) : null}

      {/* All that is written by hand is in one piece, so that no sheet holds only the lines to sign. Five lines, so that an order with eight answers and two lines of notes still fits on one sheet of A4. */}
      <div className="order-card-hand">
        <section className="order-card-lines">
          <h2>Workshop notes</h2>
          {Array.from({ length: 5 }, (_, line) => (
            <div key={line} aria-hidden="true" />
          ))}
        </section>
        <ul className="order-card-signs">
          {["Started on", "Made by", "Finished on", "Checked by"].map((sign) => (
            <li key={sign}>{sign}</li>
          ))}
        </ul>
        <p className="order-card-small order-card-stood">{card.stood}</p>
      </div>

      {personal ? (
        <section className="order-card-parcel">
          <h2>For the parcel, {orderCode}</h2>
          <p>
            <strong>{customer.name}</strong>
          </p>
          {customer.address.length > 0 ? customer.address.map((line, index) => <p key={index}>{line}</p>) : <p>No address yet</p>}
          <p>{customer.phone}</p>
        </section>
      ) : null}

      {photos.length > 0 ? (
        <section className="order-card-photos">
          <h2>
            Reference photos from the customer, <span className="whitespace-nowrap">{orderCode}</span>
          </h2>
          <ul>
            {photos.map((id) => (
              <li key={id}>
                {/* A private file, served only to logged-in staff, so it is not run through the public image optimizer. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/studio/files/order/${id}`} alt={`Reference photo ${card.photos.indexOf(id) + 1}`} onLoad={() => onPhoto?.(id, true)} onError={() => onPhoto?.(id, false)} />
                <p className="order-card-small">Photo {card.photos.indexOf(id) + 1}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}

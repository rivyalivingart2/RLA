import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";

type Texts = { t: Dictionary; href: (path: string) => string };

/** "Would you like one of your own?", in the size of a section's heading wherever it stands: larger, it would be louder than the name of the piece. The golden words stay on one line. */
function Question({ t }: { t: Dictionary }) {
  return (
    <h2 className="max-w-[14ch]">
      {t.creations.closingLead} <span className="accent-words whitespace-nowrap">{t.creations.closingAccent}</span>
    </h2>
  );
}

type ClosingProps = Pick<Texts, "t"> & {
  /** The sentence and the buttons. */
  children: ReactNode;
};

/** The closing words in the last row of the wall: the question and the buttons together, in the middle beside the pictures. */
export const ClosingInRow = ({ t, children }: ClosingProps) => (
  <div className="flex flex-col justify-center gap-6">
    <Question t={t} />
    <div>{children}</div>
  </div>
);

/** The closing words in a row of their own, under the wall. */
export const ClosingUnder = ({ t, children }: ClosingProps) => (
  <div className="mt-10 flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
    <Question t={t} />
    <div>{children}</div>
  </div>
);

/** The way to a piece of one's own, at the end of the gallery. */
export function OrderCall({ t, href }: Texts) {
  return (
    <>
      <p className="mb-5 max-w-sm text-muted">{t.creations.closingBody}</p>
      <div className="flex flex-wrap gap-3">
        <Link href={href("/custom-order")} className={buttonVariants()}>
          {t.creations.order}
        </Link>
        <Link href={href("/shop")} className={buttonVariants({ variant: "outline" })}>
          {t.creations.shop}
        </Link>
      </div>
    </>
  );
}

/** The end of a short page of one piece. The buttons of `AskForOne` are still on the screen there, so this leads on to the designs. */
export function ShopCall({ t, href }: Texts) {
  return (
    <>
      <p className="mb-5 max-w-sm text-muted">{t.creations.closingDesigns}</p>
      <Link href={href("/shop")} className={buttonVariants({ variant: "outline" })}>
        {t.creations.shop} <ArrowRight className="nudge" aria-hidden="true" />
      </Link>
    </>
  );
}

/** The way to one like it, at the page of one piece: a chat about it, and the order form. Without a WhatsApp number the form is the main way. */
export function AskForOne({ t, href, whatsapp }: Texts & { whatsapp?: string }) {
  return (
    <div className="flex flex-wrap gap-3">
      {whatsapp ? (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonVariants()}>
          {t.creations.ask}
        </a>
      ) : null}
      <Link href={href("/custom-order")} className={buttonVariants({ variant: whatsapp ? "outline" : "primary" })}>
        {t.creations.order}
      </Link>
    </div>
  );
}
